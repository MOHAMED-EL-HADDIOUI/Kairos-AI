# ADR 005: Rate Limiting & Cost Control

**Status:** Proposed  
**Date:** 2026-07-25  
**Context:** Phase 1, Item 5 — Critical for Production

---

## Context

### Problem Statement

The application currently has **no rate limiting or cost control** for AI API calls. This creates critical risks:

1. **Runaway Costs**: Users can make unlimited API calls to NVIDIA NIM, potentially generating thousands of dollars in charges
2. **Abuse Potential**: No protection against malicious or accidental API abuse
3. **No Cost Visibility**: Users don't know how much they're spending
4. **Budget Risk**: No way to enforce monthly/daily spending limits
5. **Service Degradation**: Excessive calls could trigger provider rate limits

### Audit Findings

From `AUDIT_REPORT.md`:
- **AI-02 (CRITICAL):** No rate limiting or cost estimation — potential for runaway costs
- **Phase 1, Item 5:** Must implement before production deployment
- **Impact:** Critical — Could result in unexpected charges to users

### Real-World Scenarios

**Scenario 1: Accidental Loop**
```javascript
// Bug causes infinite CV regeneration
for (let i = 0; i < 1000; i++) {
  await generateCV(); // $0.02 per call = $20 mistake
}
```

**Scenario 2: Malicious User**
```javascript
// User intentionally spams API
while (true) {
  await chat('test'); // Racks up charges
}
```

**Scenario 3: Large Batch Operation**
```javascript
// User processes 500 resumes without cost awareness
jobs.forEach(async (job) => {
  await generateCoverLetter(job); // $10+ without warning
});
```

---

## Decision

Implement a **multi-layer rate limiting and cost control system** with:

1. **Request Rate Limiting**: Limit requests per time window
2. **Cost Estimation**: Calculate costs before execution
3. **Budget Enforcement**: Monthly/daily spending limits
4. **Usage Tracking**: Persistent usage history
5. **User Notifications**: Warnings and alerts
6. **Graceful Degradation**: Fallback when limits hit

---

## Architecture

### 1. RateLimiter Service (`src/main/rate-limiter.js`)

**Responsibilities:**
- Track API calls per user per time window
- Enforce rate limits (requests/minute, requests/hour, requests/day)
- Store usage in database
- Provide usage statistics

**Algorithm**: Token Bucket with sliding window

```javascript
class RateLimiter {
  constructor(database) {
    this.db = database;
    this.limits = {
      perMinute: 10,
      perHour: 100,
      perDay: 500
    };
  }

  async checkLimit(userId, operation) {
    // Check all time windows
    const windows = [
      { key: 'minute', limit: this.limits.perMinute, duration: 60 * 1000 },
      { key: 'hour', limit: this.limits.perHour, duration: 60 * 60 * 1000 },
      { key: 'day', limit: this.limits.perDay, duration: 24 * 60 * 60 * 1000 }
    ];

    for (const window of windows) {
      const count = await this.getUsageCount(userId, window.duration);
      if (count >= window.limit) {
        return {
          allowed: false,
          reason: `Rate limit exceeded: ${count}/${window.limit} requests per ${window.key}`,
          retryAfter: await this.getRetryAfter(userId, window)
        };
      }
    }

    return { allowed: true };
  }

  async recordUsage(userId, operation, cost, tokens) {
    await this.db.run(`
      INSERT INTO api_usage (user_id, operation, cost, tokens_used, timestamp)
      VALUES (?, ?, ?, ?, ?)
    `, [userId, operation, cost, tokens, Date.now()]);
  }
}
```

### 2. CostEstimator Service (`src/main/cost-estimator.js`)

**Responsibilities:**
- Estimate costs before API calls
- Track actual costs after calls
- Calculate token usage
- Provide cost breakdown

**Pricing Model** (NVIDIA NIM as of 2026):
- Input tokens: $0.002 per 1K tokens
- Output tokens: $0.008 per 1K tokens
- Average CV generation: ~2K input + 3K output = $0.028

```javascript
class CostEstimator {
  constructor() {
    this.pricing = {
      nim: {
        inputTokens: 0.002 / 1000,   // per token
        outputTokens: 0.008 / 1000    // per token
      }
    };

    this.estimates = {
      chat: { input: 500, output: 1000 },        // ~$0.01
      cvGeneration: { input: 2000, output: 3000 }, // ~$0.028
      coverLetter: { input: 1500, output: 2000 },  // ~$0.019
      jobMatch: { input: 1000, output: 500 }       // ~$0.006
    };
  }

  estimateCost(operation, inputSize = null) {
    const estimate = this.estimates[operation] || this.estimates.chat;
    
    const inputTokens = inputSize || estimate.input;
    const outputTokens = estimate.output;

    const cost = 
      (inputTokens * this.pricing.nim.inputTokens) +
      (outputTokens * this.pricing.nim.outputTokens);

    return {
      operation,
      estimatedInputTokens: inputTokens,
      estimatedOutputTokens: outputTokens,
      estimatedCost: cost,
      currency: 'USD'
    };
  }

  calculateActualCost(inputTokens, outputTokens) {
    return {
      inputCost: inputTokens * this.pricing.nim.inputTokens,
      outputCost: outputTokens * this.pricing.nim.outputTokens,
      totalCost: (inputTokens * this.pricing.nim.inputTokens) +
                 (outputTokens * this.pricing.nim.outputTokens)
    };
  }
}
```

### 3. BudgetManager Service (`src/main/budget-manager.js`)

**Responsibilities:**
- Track spending per user
- Enforce daily/monthly budgets
- Send alerts at thresholds (50%, 80%, 100%)
- Provide spending reports

```javascript
class BudgetManager {
  constructor(database) {
    this.db = database;
    this.defaultLimits = {
      daily: 5.00,    // $5 per day
      monthly: 100.00  // $100 per month
    };
  }

  async checkBudget(userId, estimatedCost) {
    const userLimits = await this.getUserLimits(userId);
    const spending = await this.getCurrentSpending(userId);

    // Check daily budget
    if (spending.daily + estimatedCost > userLimits.daily) {
      return {
        allowed: false,
        reason: 'Daily budget exceeded',
        current: spending.daily,
        limit: userLimits.daily,
        remaining: Math.max(0, userLimits.daily - spending.daily)
      };
    }

    // Check monthly budget
    if (spending.monthly + estimatedCost > userLimits.monthly) {
      return {
        allowed: false,
        reason: 'Monthly budget exceeded',
        current: spending.monthly,
        limit: userLimits.monthly,
        remaining: Math.max(0, userLimits.monthly - spending.monthly)
      };
    }

    // Check alert thresholds
    const alerts = [];
    if (spending.monthly + estimatedCost > userLimits.monthly * 0.8) {
      alerts.push({ level: 'warning', message: '80% of monthly budget used' });
    }

    return { allowed: true, alerts };
  }

  async recordSpending(userId, cost) {
    await this.db.run(`
      INSERT INTO budget_tracking (user_id, amount, timestamp)
      VALUES (?, ?, ?)
    `, [userId, cost, Date.now()]);
  }
}
```

### 4. Database Schema Updates

Add three new tables to `schema.sql`:

```sql
-- API usage tracking
CREATE TABLE IF NOT EXISTS api_usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  operation TEXT NOT NULL,
  cost REAL NOT NULL,
  tokens_used INTEGER NOT NULL,
  timestamp INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_api_usage_user_time ON api_usage(user_id, timestamp);
CREATE INDEX idx_api_usage_operation ON api_usage(operation);

-- Budget configuration per user
CREATE TABLE IF NOT EXISTS budget_limits (
  user_id INTEGER PRIMARY KEY,
  daily_limit REAL NOT NULL DEFAULT 5.0,
  monthly_limit REAL NOT NULL DEFAULT 100.0,
  alert_threshold REAL NOT NULL DEFAULT 0.8,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Budget tracking history
CREATE TABLE IF NOT EXISTS budget_tracking (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  amount REAL NOT NULL,
  timestamp INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_budget_tracking_user_time ON budget_tracking(user_id, timestamp);
```

### 5. NIM Client Integration

Wrap all NIM API calls with rate limiting and cost control:

```javascript
// src/renderer/lib/nim-client.js
class NIMClient {
  async chat(messages, options = {}) {
    // 1. Check rate limit
    const rateCheck = await window.cvgenie.rateLimit.check('chat');
    if (!rateCheck.allowed) {
      throw new RateLimitError(rateCheck.reason, rateCheck.retryAfter);
    }

    // 2. Estimate cost
    const estimate = await window.cvgenie.costEstimator.estimate('chat', 
      JSON.stringify(messages).length / 4); // rough token estimate

    // 3. Check budget
    const budgetCheck = await window.cvgenie.budget.check(estimate.estimatedCost);
    if (!budgetCheck.allowed) {
      throw new BudgetExceededError(budgetCheck.reason, budgetCheck.remaining);
    }

    // 4. Show confirmation if cost is high
    if (estimate.estimatedCost > 0.10 && !options.skipConfirmation) {
      const confirmed = await this.confirmCost(estimate);
      if (!confirmed) {
        throw new UserCancelledError('User cancelled operation');
      }
    }

    // 5. Make API call
    const startTime = Date.now();
    const response = await this.makeRequest(messages, options);
    const duration = Date.now() - startTime;

    // 6. Record actual usage
    const actualCost = await window.cvgenie.costEstimator.calculateActual(
      response.usage.prompt_tokens,
      response.usage.completion_tokens
    );

    await window.cvgenie.rateLimit.record('chat', actualCost, 
      response.usage.prompt_tokens + response.usage.completion_tokens);

    await window.cvgenie.budget.record(actualCost);

    return response;
  }
}
```

### 6. UI Components

#### Cost Confirmation Dialog
```javascript
// src/renderer/lib/cost-confirmation.js
class CostConfirmation {
  static async show(estimate) {
    const modal = document.createElement('div');
    modal.className = 'cost-confirmation-modal';
    modal.innerHTML = `
      <div class="cost-modal-content">
        <h3>Confirm API Call</h3>
        <div class="cost-details">
          <p>Operation: <strong>${estimate.operation}</strong></p>
          <p>Estimated Cost: <strong>$${estimate.estimatedCost.toFixed(4)}</strong></p>
          <p>Tokens: ~${estimate.estimatedInputTokens + estimate.estimatedOutputTokens}</p>
        </div>
        <div class="cost-actions">
          <button class="btn-cancel">Cancel</button>
          <button class="btn-confirm">Proceed ($${estimate.estimatedCost.toFixed(4)})</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    return new Promise((resolve) => {
      modal.querySelector('.btn-confirm').onclick = () => {
        modal.remove();
        resolve(true);
      };
      modal.querySelector('.btn-cancel').onclick = () => {
        modal.remove();
        resolve(false);
      };
    });
  }
}
```

#### Usage Dashboard
```javascript
// Add to Settings view
async function renderUsageStats() {
  const stats = await window.cvgenie.rateLimit.getStats();
  const spending = await window.cvgenie.budget.getSpending();

  return `
    <div class="usage-dashboard">
      <h3>API Usage & Costs</h3>
      
      <div class="usage-summary">
        <div class="stat-card">
          <h4>Today</h4>
          <p class="stat-value">${stats.today} requests</p>
          <p class="stat-cost">$${spending.today.toFixed(2)}</p>
        </div>
        
        <div class="stat-card">
          <h4>This Month</h4>
          <p class="stat-value">${stats.month} requests</p>
          <p class="stat-cost">$${spending.month.toFixed(2)}</p>
        </div>
        
        <div class="stat-card">
          <h4>Budget Remaining</h4>
          <p class="stat-value">${spending.monthlyRemaining.toFixed(0)}%</p>
          <p class="stat-cost">$${spending.monthlyRemainingDollars.toFixed(2)}</p>
        </div>
      </div>

      <div class="budget-controls">
        <label>
          Daily Limit: $<input type="number" value="${spending.limits.daily}" step="0.50" min="0" />
        </label>
        <label>
          Monthly Limit: $<input type="number" value="${spending.limits.monthly}" step="5" min="0" />
        </label>
        <button>Save Limits</button>
      </div>

      <div class="usage-chart">
        <!-- Chart showing usage over time -->
      </div>
    </div>
  `;
}
```

---

## Implementation Plan

### Phase 1: Core Services (Day 1-2)

1. **Database Schema** (2 hours)
   - Add 3 new tables to `schema.sql`
   - Update schema version to v3
   - Test migration

2. **RateLimiter Service** (4 hours)
   - Implement token bucket algorithm
   - Add sliding window tracking
   - Write 10 unit tests

3. **CostEstimator Service** (3 hours)
   - Add pricing configuration
   - Implement estimation logic
   - Add token counting
   - Write 8 unit tests

4. **BudgetManager Service** (3 hours)
   - Implement budget checking
   - Add alert thresholds
   - Track spending
   - Write 10 unit tests

### Phase 2: Integration (Day 2-3)

5. **IPC Handlers** (2 hours)
   - Add 12 new IPC handlers in `main.js`
   - Update `preload.js` with new APIs
   - Test IPC communication

6. **NIM Client Wrapper** (4 hours)
   - Wrap all API calls with checks
   - Add error handling
   - Implement retry logic
   - Write integration tests

7. **Error Classes** (1 hour)
   - `RateLimitError`
   - `BudgetExceededError`
   - `CostEstimationError`

### Phase 3: UI Components (Day 3)

8. **Cost Confirmation Modal** (2 hours)
   - Create modal component
   - Add CSS styling
   - Wire up to NIM client

9. **Usage Dashboard** (3 hours)
   - Add to Settings view
   - Create charts/graphs
   - Add budget controls

10. **Budget Alerts** (2 hours)
    - Toast notifications for thresholds
    - Warning dialogs
    - Email alerts (optional)

---

## Configuration

### Default Limits

```javascript
const DEFAULT_LIMITS = {
  rateLimit: {
    perMinute: 10,
    perHour: 100,
    perDay: 500
  },
  budget: {
    daily: 5.00,    // USD
    monthly: 100.00 // USD
  },
  alerts: {
    threshold: 0.8, // Alert at 80%
    methods: ['toast', 'modal'] // notification methods
  },
  confirmation: {
    threshold: 0.10, // Confirm if cost > $0.10
    skipForSmall: true
  }
};
```

### Per-User Overrides

Users can configure their own limits in Settings:
- Custom daily/monthly budgets
- Alert thresholds
- Confirmation preferences
- Rate limit adjustments (within platform limits)

---

## Testing Strategy

### Unit Tests (30 tests)

**RateLimiter** (10 tests):
- Should enforce per-minute limit
- Should enforce per-hour limit
- Should enforce per-day limit
- Should reset counters after window
- Should track usage correctly
- Should calculate retry-after
- Should handle concurrent requests
- Should persist usage to database
- Should retrieve usage statistics
- Should cleanup old usage records

**CostEstimator** (8 tests):
- Should estimate chat cost correctly
- Should estimate CV generation cost
- Should estimate cover letter cost
- Should calculate actual cost from tokens
- Should handle custom input sizes
- Should return cost breakdown
- Should handle unknown operations
- Should format costs correctly

**BudgetManager** (10 tests):
- Should enforce daily budget
- Should enforce monthly budget
- Should allow requests under budget
- Should send 80% alert
- Should send 50% alert
- Should track spending history
- Should reset daily spending
- Should reset monthly spending
- Should update user limits
- Should retrieve spending statistics

### Integration Tests (5 tests)
- Full flow: check rate → estimate → check budget → execute → record
- Rate limit exceeded scenario
- Budget exceeded scenario
- Cost confirmation workflow
- Multi-user concurrent usage

### Manual Testing Checklist
- [ ] Make 10 rapid API calls (should hit rate limit)
- [ ] Spend $5 in one day (should hit daily budget)
- [ ] Configure custom limits
- [ ] View usage dashboard
- [ ] Receive budget alerts
- [ ] Confirm high-cost operations
- [ ] Test with multiple users

---

## Monitoring & Observability

### Metrics to Track
1. **Rate Limit Hits**: How often users hit limits
2. **Budget Exhaustion**: How often budgets are exceeded
3. **Average Cost per Operation**: Track cost trends
4. **Top Spenders**: Identify heavy users
5. **Most Expensive Operations**: Which features cost most

### Logs to Capture
- Rate limit violations (with user context)
- Budget exceeded events
- High-cost operations (>$1)
- Cost estimation errors
- API failures due to limits

---

## Security Considerations

### Data Privacy
- Usage tracking is per-user, not shared
- Cost data stored locally in SQLite
- Optional anonymous telemetry (opt-in)

### Abuse Prevention
- Maximum rate limits cannot be bypassed
- Budget limits enforced server-side (IPC only)
- Admin can set platform-wide limits

### Fail-Safe Mechanisms
- If rate limiter fails, default to deny
- If cost estimator fails, assume high cost
- If budget check fails, block request

---

## Performance Impact

- **Rate Limit Check**: <5ms (in-memory + DB lookup)
- **Cost Estimation**: <1ms (calculation only)
- **Budget Check**: <5ms (DB query + calculation)
- **Total Overhead**: ~10ms per API call

**Acceptable**: 10ms overhead on 2-5 second API calls is 0.2-0.5% impact.

---

## Alternatives Considered

### 1. Server-Side Rate Limiting Only
**Rejected**: Requires backend infrastructure, adds complexity, network dependency.

### 2. Simple Counter Without Sliding Window
**Rejected**: Easy to bypass with timing attacks, less accurate.

### 3. Blockchain-Based Usage Tracking
**Rejected**: Overkill for local desktop app, adds unnecessary complexity.

### 4. No Cost Estimation, Only Actual Tracking
**Rejected**: Users can't make informed decisions before expensive operations.

---

## Risks & Mitigations

| Risk | Probability | Impact | Mitigation |
|------|-------------|--------|------------|
| Users bypass limits | Low | High | IPC-only, no renderer access to internals |
| Cost estimation inaccurate | Medium | Medium | Track actual costs, adjust estimates over time |
| Database corruption | Low | High | Regular backups, transaction safety |
| Rate limiter performance | Low | Low | In-memory caching, indexed queries |
| User frustration with limits | Medium | Medium | Clear messaging, adjustable limits |

---

## Success Criteria

✅ **Implementation Complete When:**
1. All rate limits enforced across all AI operations
2. Cost estimation accurate within 20%
3. Budget alerts trigger at correct thresholds
4. Usage dashboard displays real-time data
5. 30 unit tests passing (100%)
6. 5 integration tests passing (100%)
7. Manual testing checklist complete
8. Documentation updated

✅ **Production Ready When:**
- No runaway cost incidents in 2 weeks of testing
- User feedback positive on limit UX
- Performance overhead <20ms per call
- Zero security bypasses found

---

## Documentation

### User-Facing Documentation
- **Settings Guide**: How to configure budgets
- **Cost Transparency**: Explanation of pricing
- **Troubleshooting**: What to do when limits hit

### Developer Documentation
- **API Reference**: RateLimiter, CostEstimator, BudgetManager APIs
- **Integration Guide**: How to wrap new AI operations
- **Testing Guide**: How to test rate limiting

---

## Future Enhancements

1. **Machine Learning Cost Prediction**: Learn actual costs over time
2. **Cost Breakdown by Feature**: Show which features cost most
3. **Budget Sharing**: Family/team shared budgets
4. **Prepaid Credits**: Buy credits in advance
5. **Cost Optimization Tips**: Suggest ways to reduce costs
6. **Historical Analytics**: Cost trends over months
7. **Export Usage Reports**: CSV/PDF export for accounting

---

## Approval

**Proposed by:** AI Implementation Team  
**Date:** 2026-07-25  
**Status:** Pending Review  
**Dependencies:** 
- ✅ ADR 001 (SQLite) — Database required for tracking
- ✅ ADR 002 (Authentication) — User context required
- ✅ ADR 004 (Error Handling) — Error infrastructure needed

**Approved by:** _Pending_  
**Review Date:** _After Phase 1, Item 4 completion_
