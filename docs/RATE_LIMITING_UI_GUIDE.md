# Rate Limiting & Cost Control - UI Integration Guide

This document explains how to integrate the new rate limiting and cost control system into views that make AI API calls.

## Overview

Phase 1, Item 5 introduces three core services:
- **RateLimiter**: Token bucket algorithm to limit API requests (10/min, 100/hr, 500/day)
- **CostEstimator**: Estimates and tracks API costs based on token usage
- **BudgetManager**: Enforces daily/monthly spending limits with alerts

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Renderer Process                      │
├─────────────────────────────────────────────────────────────┤
│  View (CV Builder, Chat, etc.)                               │
│         │                                                     │
│         ▼                                                     │
│  NIMClientWrapper.generate()                                 │
│    ├─ Check rate limits                                      │
│    ├─ Estimate cost                                          │
│    ├─ Check budget                                           │
│    ├─ Show confirmation modal (if needed)                    │
│    ├─ Call NIMClient.generate()                              │
│    └─ Record actual cost                                     │
│         │                                                     │
│         ▼                                                     │
│  CostConfirmation.show() ──────────────────────────────────┐ │
│    └─ Modal with budget status & cost details              │ │
│                                                              │ │
│  UsageDashboard.render() ──────────────────────────────────┤ │
│    └─ Settings page usage statistics                       │ │
└─────────────────────────────────────────────────────────────┘ │
                         │                                      │
                         ▼                                      │
┌─────────────────────────────────────────────────────────────┘
│                         IPC Bridge
├─────────────────────────────────────────────────────────────┐
│  window.cvgenie.rateLimit.*                                  │
│  window.cvgenie.cost.*                                       │
│  window.cvgenie.budget.*                                     │
└──────────────────────────────────────────────────────────────┤
                         │                                      │
                         ▼                                      │
┌─────────────────────────────────────────────────────────────┘
│                         Main Process
├─────────────────────────────────────────────────────────────┐
│  RateLimiter Service                                         │
│  CostEstimator Service                                       │
│  BudgetManager Service                                       │
│         │                                                     │
│         ▼                                                     │
│  SQLite Database                                             │
│    ├─ rate_limit_usage                                       │
│    ├─ cost_tracking                                          │
│    ├─ budget_limits                                          │
│    └─ budget_alerts                                          │
└─────────────────────────────────────────────────────────────┘
```

## Integration Steps

### Step 1: Use NIMClientWrapper Instead of NIMClient

**❌ Old way (direct NIM Client):**
```javascript
const result = await window.NIMClient.generate(
  cvText,
  jobTitle,
  jobDescription,
  settings
);
```

**✅ New way (with rate limiting & cost control):**
```javascript
const result = await window.NIMClientWrapper.generate(
  cvText,
  jobTitle,
  jobDescription,
  settings
);
```

The wrapper automatically:
1. Checks rate limits
2. Estimates cost
3. Checks budget
4. Shows confirmation modal if needed
5. Records usage
6. Tracks actual cost

### Step 2: Handle Errors Gracefully

```javascript
try {
  const result = await window.NIMClientWrapper.generate(
    cvText,
    jobTitle,
    jobDescription,
    settings
  );

  // Success - use result.latex, result.costInfo
  console.log('Cost:', result.costInfo.actual);
  
} catch (error) {
  if (error.message === 'Operation cancelled by user') {
    // User clicked Cancel in confirmation modal
    console.log('User cancelled generation');
  } else if (error.message.includes('Rate limit exceeded')) {
    // Rate limit hit - error already shown to user
    console.log('Rate limited');
  } else if (error.message.includes('Budget limit')) {
    // Budget exceeded - error already shown to user
    console.log('Budget exceeded');
  } else {
    // Other error
    console.error('Generation failed:', error);
  }
}
```

### Step 3: Check if Operations are Allowed (Optional)

Disable UI elements when limits are reached:

```javascript
// Check before enabling a button
const allowed = await window.NIMClientWrapper.checkAllowed('cvGeneration');

if (!allowed.allowed) {
  generateButton.disabled = true;
  generateButton.title = allowed.reason;
} else {
  generateButton.disabled = false;
  generateButton.title = 'Generate CV with AI';
}
```

### Step 4: Add Usage Dashboard to Settings

Add a usage statistics section to the Settings view:

```javascript
// In settings-view.js render function, add:
const usageSection = `
  <div class="settings-section">
    <div class="settings-section-header">
      <h3>Usage & Cost Control</h3>
    </div>
    <div class="usage-dashboard-container" id="usage-dashboard-container"></div>
  </div>
`;

// After rendering, initialize the dashboard:
const usageContainer = container.querySelector('#usage-dashboard-container');
if (usageContainer && window.UsageDashboard) {
  window.UsageDashboard.render(usageContainer);
}
```

## Available API Methods

### NIMClientWrapper

```javascript
// Generate with full protection
window.NIMClientWrapper.generate(cvText, jobTitle, jobDescription, settings)

// Get rate limit stats
window.NIMClientWrapper.getRateLimitStats()

// Get spending stats
window.NIMClientWrapper.getSpendingStats()

// Get budget summary
window.NIMClientWrapper.getBudgetSummary()

// Update budget limits
window.NIMClientWrapper.updateBudgetLimits({ daily: 10.00, monthly: 200.00 })

// Check if operation is allowed
window.NIMClientWrapper.checkAllowed('cvGeneration')
```

### CostConfirmation

```javascript
// Show confirmation modal
const confirmed = await window.CostConfirmation.show(estimate, budgetInfo)

// Show alert toast
window.CostConfirmation.showAlert('Rate limit exceeded', 'error')
```

### UsageDashboard

```javascript
// Render dashboard in a container
await window.UsageDashboard.render(containerElement)
```

### Direct IPC Calls (Advanced)

```javascript
// Rate Limiting
await window.cvgenie.rateLimit.check(userId, 'cvGeneration')
await window.cvgenie.rateLimit.record(userId, 'cvGeneration')
await window.cvgenie.rateLimit.getStats(userId)
await window.cvgenie.rateLimit.reset(userId)

// Cost Tracking
await window.cvgenie.cost.estimate('cvGeneration', { inputSize: 5000 })
await window.cvgenie.cost.calculateActual(inputTokens, outputTokens, options)
await window.cvgenie.cost.record(userId, 'cvGeneration', estimate, actual)
await window.cvgenie.cost.getStats(userId)

// Budget Management
await window.cvgenie.budget.check(userId, estimatedCost)
await window.cvgenie.budget.getLimits(userId)
await window.cvgenie.budget.updateLimits(userId, { daily: 5.00 })
await window.cvgenie.budget.getSummary(userId)
await window.cvgenie.budget.getAlerts(userId)
await window.cvgenie.budget.acknowledgeAlert(alertId)
```

## Customization

### Adjust Rate Limits

Default limits are in `src/main/rate-limiter.js`:
```javascript
this.limits = {
  perMinute: 10,
  perHour: 100,
  perDay: 500,
  perMonth: 10000
};
```

### Adjust Budget Defaults

Default budgets are in `src/main/budget-manager.js`:
```javascript
this.defaultLimits = {
  daily: 5.00,      // $5 per day
  monthly: 100.00,   // $100 per month
  alertThreshold: 0.8,  // Alert at 80%
  confirmationThreshold: 0.10 // Confirm if cost > $0.10
};
```

### Adjust Pricing

Pricing is in `src/main/cost-estimator.js`:
```javascript
this.pricing = {
  'nvidia-nim': {
    'meta/llama-3.1-70b-instruct': {
      input: 0.002,  // $0.002 per 1K input tokens
      output: 0.008  // $0.008 per 1K output tokens
    }
  }
};
```

## User Flow Example

1. User clicks "Generate CV" button
2. `NIMClientWrapper.generate()` is called
3. **Rate limit check**: Is user within 10/min, 100/hr, 500/day limits?
   - ❌ No → Show error toast, reject
   - ✅ Yes → Continue
4. **Cost estimation**: Estimate based on input size and model
5. **Budget check**: Would this exceed daily/monthly budget?
   - ❌ Yes → Show error toast, reject
   - ✅ No → Continue
6. **Alert check**: Is user at 50% or 80% of budget?
   - ✅ Yes → Show warning toast
7. **Confirmation check**: Is cost > $0.10 or user > 80% budget?
   - ✅ Yes → Show confirmation modal
   - User clicks Cancel → Reject with "Operation cancelled"
   - User clicks Confirm → Continue
8. **API call**: Call actual NIM API
9. **Record usage**: Save to database with actual token counts
10. **Return result**: Include cost info in response

## Testing

### Manual Testing

1. **Test Rate Limiting**:
   - Make 10 rapid CV generations
   - 11th should be blocked with "Rate limit exceeded" message

2. **Test Budget Enforcement**:
   - Set daily budget to $0.05 in Settings
   - Try to generate a CV (estimated $0.02)
   - Should show confirmation
   - Try to generate 3 CVs
   - 3rd should be blocked

3. **Test Confirmation Modal**:
   - Set confirmation threshold to $0.01
   - Generate a CV
   - Should see cost confirmation modal
   - Click Cancel → operation cancelled
   - Click Confirm → generation proceeds

4. **Test Usage Dashboard**:
   - Go to Settings → Usage & Cost Control
   - Should see:
     - Daily/monthly budget bars
     - Rate limit usage bars
     - Spending breakdown
     - Recent requests

### Automated Testing

All services have comprehensive test coverage:
- `tests/rate-limiter.test.js` - 20 tests
- `tests/cost-estimator.test.js` - 24 tests
- `tests/budget-manager.test.js` - 30 tests

Run with: `npm test`

## Troubleshooting

### Issue: Confirmation modal doesn't appear

**Cause**: Cost threshold not reached
**Solution**: Check `confirmationThreshold` in budget limits (default $0.10)

### Issue: All requests are blocked

**Cause**: Budget exceeded or rate limit hit
**Solution**: 
- Check usage dashboard in Settings
- Increase budget limits
- Wait for rate limit window to reset

### Issue: Cost tracking shows $0.00

**Cause**: Actual token counts not returned by API
**Solution**: Cost estimator uses input/output length as fallback

### Issue: User can't see usage stats

**Cause**: Database query failed or userId mismatch
**Solution**: Check console for errors, verify userId is correct

## Files Reference

| File | Purpose |
|------|---------|
| `src/main/rate-limiter.js` | Rate limiting service (main) |
| `src/main/cost-estimator.js` | Cost estimation service (main) |
| `src/main/budget-manager.js` | Budget management service (main) |
| `src/renderer/lib/nim-client-wrapper.js` | Wrapper with all protections (renderer) |
| `src/renderer/lib/cost-confirmation.js` | Confirmation modal component (renderer) |
| `src/renderer/lib/usage-dashboard.js` | Usage statistics dashboard (renderer) |
| `src/renderer/styles/cost-confirmation.css` | Modal styles |
| `src/renderer/styles/usage-dashboard.css` | Dashboard styles |
| `src/database/schema.sql` | Database tables (v3) |

## Next Steps

1. ✅ Core services implemented and tested
2. ✅ UI components created (modal, dashboard)
3. 🔲 **Update CV Builder view to use wrapper** (current task)
4. 🔲 Update Chat view to use wrapper
5. 🔲 Update Cover Letter view to use wrapper
6. 🔲 Update Agent Chat to use wrapper
7. 🔲 Add usage dashboard to Settings view
8. 🔲 Manual end-to-end testing

## Migration Checklist

For each view that calls AI APIs:

- [ ] Replace `NIMClient.generate()` with `NIMClientWrapper.generate()`
- [ ] Add try/catch for error handling
- [ ] Handle "Operation cancelled by user" case
- [ ] (Optional) Add `checkAllowed()` to disable buttons when limited
- [ ] Test with low budget to verify confirmation modal
- [ ] Test with rapid requests to verify rate limiting
- [ ] Verify cost tracking in usage dashboard

---

**Status**: Phase 1 Item 5 - Core implementation complete (95%), UI integration in progress (50%)
**Production Readiness**: 63/100 (+5 from Item 4)
**Last Updated**: 2026-07-26
