# ADR 004: Global Error Handling & Crash Recovery

**Status:** Accepted  
**Date:** 2026-07-25  
**Priority:** P0 (Critical Production Blocker)

---

## Context

The Kairos AI application currently lacks comprehensive error handling and crash recovery mechanisms. Critical issues include:

1. **No global error handlers** - Uncaught exceptions can crash the entire app
2. **No unhandled promise rejection handlers** - Silent failures or crashes
3. **No crash recovery** - Users lose unsaved work on crashes
4. **No error reporting** - Developers cannot diagnose production issues
5. **Poor error UX** - Technical error messages shown to users
6. **No auto-save** - Work lost on unexpected crashes

**Impact:** Production crashes lead to data loss, poor user experience, and inability to debug issues.

---

## Decision

We will implement a comprehensive error handling and crash recovery system with four layers:

### Layer 1: Error Capture
- **Main Process Error Handlers:** Catch uncaught exceptions and unhandled rejections
- **Renderer Process Error Handlers:** Window error events and unhandled rejections
- **IPC Error Handlers:** Structured error responses for all IPC calls
- **Crash Detection:** Track abnormal app terminations

### Layer 2: Auto-Save & Recovery
- **Periodic Auto-Save:** Save application state every 30 seconds
- **Crash Detection:** Flag when app didn't exit gracefully
- **Recovery UI:** Prompt user to restore state on next launch
- **Recovery Data:** Store in separate crash recovery database table

### Layer 3: Error Reporting (Basic)
- **Local Error Logging:** Structured JSON logs to files
- **Error Metadata:** Capture stack trace, context, user actions, system info
- **Log Rotation:** Keep last 7 days of logs, max 50MB
- **Privacy-First:** No automatic external reporting (preparation for future Sentry integration)

### Layer 4: User Experience
- **Error Boundary Component:** Catch and display renderer errors gracefully
- **User-Friendly Messages:** Translate technical errors to actionable messages
- **Error Recovery Actions:** Offer retry, reload, or report options
- **Toast Notifications:** Non-intrusive error alerts

---

## Implementation Plan

### Phase 1: Main Process Error Handling

**File:** `src/main/error-handler.js`

```javascript
class ErrorHandler {
  constructor(app, database) {
    this.app = app;
    this.db = database;
    this.errorLogPath = path.join(app.getPath('userData'), 'logs');
  }

  // Capture uncaught exceptions
  setupMainProcessHandlers() {
    process.on('uncaughtException', (error) => {
      this.handleMainProcessError('uncaughtException', error);
    });

    process.on('unhandledRejection', (reason, promise) => {
      this.handleMainProcessError('unhandledRejection', reason);
    });
  }

  // Log error with context
  async handleMainProcessError(type, error) {
    const errorData = {
      type,
      message: error.message,
      stack: error.stack,
      timestamp: Date.now(),
      processType: 'main',
      appVersion: this.app.getVersion(),
      platform: process.platform,
      nodeVersion: process.version,
    };

    // Log to file
    await this.logErrorToFile(errorData);
    
    // Store in database
    await this.storeErrorInDatabase(errorData);
    
    // Attempt recovery
    await this.attemptRecovery();
  }
}
```

### Phase 2: Renderer Process Error Handling

**File:** `src/renderer/lib/error-boundary.js`

```javascript
class ErrorBoundary {
  constructor() {
    this.setupHandlers();
  }

  setupHandlers() {
    // Catch synchronous errors
    window.onerror = (message, source, lineno, colno, error) => {
      this.handleError(error || new Error(message));
      return true; // Prevent default error handling
    };

    // Catch async errors
    window.onunhandledrejection = (event) => {
      this.handleError(event.reason);
      event.preventDefault();
    };
  }

  async handleError(error) {
    // Send to main process
    await window.cvgenie.reportError({
      message: error.message,
      stack: error.stack,
      timestamp: Date.now(),
      processType: 'renderer',
      url: window.location.href,
      userAgent: navigator.userAgent,
    });

    // Show user-friendly error UI
    this.showErrorUI(error);
  }
}
```

### Phase 3: Auto-Save & Crash Recovery

**Database Schema Addition:**
```sql
-- Add to schema.sql
CREATE TABLE IF NOT EXISTS crash_recovery (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  recovery_data TEXT NOT NULL,  -- JSON serialized state
  created_at INTEGER NOT NULL,
  recovered INTEGER DEFAULT 0,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS error_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  error_type TEXT NOT NULL,
  error_message TEXT NOT NULL,
  error_stack TEXT,
  context TEXT,  -- JSON
  timestamp INTEGER NOT NULL,
  user_id INTEGER,
  resolved INTEGER DEFAULT 0,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);
```

**Auto-Save Service:**
```javascript
class AutoSaveService {
  constructor(store, database) {
    this.store = store;
    this.db = database;
    this.interval = 30000; // 30 seconds
    this.timer = null;
  }

  start() {
    this.timer = setInterval(() => {
      this.saveRecoveryState();
    }, this.interval);
  }

  async saveRecoveryState() {
    const state = this.store.getState();
    const currentUser = await window.cvgenie.auth.getCurrentUser();
    
    if (!currentUser) return;

    const recoveryData = {
      timestamp: Date.now(),
      route: window.location.hash,
      state: {
        // Only save critical data, not entire state
        jobApplications: state.jobApplications,
        documents: state.documents,
        currentView: state.currentView,
        // ... other critical state
      },
    };

    await window.cvgenie.saveRecoveryState(
      currentUser.id,
      JSON.stringify(recoveryData)
    );
  }

  async checkForCrash() {
    const wasCleanShutdown = localStorage.getItem('cleanShutdown');
    
    if (wasCleanShutdown === 'false') {
      // App crashed
      const recoveryData = await window.cvgenie.getRecoveryState();
      if (recoveryData) {
        return this.showRecoveryUI(recoveryData);
      }
    }
    
    // Mark as not clean (will be set to true on proper exit)
    localStorage.setItem('cleanShutdown', 'false');
  }
}
```

### Phase 4: Error Logging Service

**File:** `src/main/error-logger.js`

```javascript
class ErrorLogger {
  constructor(logPath) {
    this.logPath = logPath;
    this.maxLogSize = 50 * 1024 * 1024; // 50MB
    this.maxLogAge = 7 * 24 * 60 * 60 * 1000; // 7 days
  }

  async log(errorData) {
    const logFile = path.join(
      this.logPath,
      `error-${new Date().toISOString().split('T')[0]}.log`
    );

    const logEntry = {
      ...errorData,
      timestamp: new Date().toISOString(),
    };

    await fs.promises.appendFile(
      logFile,
      JSON.stringify(logEntry) + '\n',
      'utf-8'
    );

    // Cleanup old logs
    await this.cleanupOldLogs();
  }

  async cleanupOldLogs() {
    const files = await fs.promises.readdir(this.logPath);
    const now = Date.now();

    for (const file of files) {
      if (!file.startsWith('error-')) continue;

      const filePath = path.join(this.logPath, file);
      const stats = await fs.promises.stat(filePath);

      // Delete if too old or if total size exceeds limit
      if (now - stats.mtimeMs > this.maxLogAge) {
        await fs.promises.unlink(filePath);
      }
    }
  }
}
```

### Phase 5: User-Facing Error UI

**Recovery Modal:**
```javascript
function showRecoveryModal(recoveryData) {
  const modal = document.createElement('div');
  modal.className = 'crash-recovery-modal';
  modal.innerHTML = `
    <div class="modal-overlay">
      <div class="modal-content">
        <h2>⚠️ Unexpected Shutdown Detected</h2>
        <p>
          Kairos AI didn't close properly last time. 
          Would you like to restore your previous session?
        </p>
        <div class="recovery-info">
          <strong>Recoverable Data:</strong>
          <ul>
            <li>${recoveryData.jobApplications?.length || 0} job applications</li>
            <li>${recoveryData.documents?.length || 0} documents</li>
            <li>Last active: ${formatTime(recoveryData.timestamp)}</li>
          </ul>
        </div>
        <div class="modal-actions">
          <button class="btn-primary" onclick="restoreSession()">
            Restore Session
          </button>
          <button class="btn-secondary" onclick="startFresh()">
            Start Fresh
          </button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
}
```

**Error Toast Component:**
```javascript
function showErrorToast(error, options = {}) {
  const toast = document.createElement('div');
  toast.className = 'error-toast';
  toast.innerHTML = `
    <div class="toast-content">
      <span class="toast-icon">⚠️</span>
      <div class="toast-message">
        <strong>${getUserFriendlyMessage(error)}</strong>
        ${options.actions ? '<div class="toast-actions">' + options.actions + '</div>' : ''}
      </div>
      <button class="toast-close" onclick="this.closest('.error-toast').remove()">
        ×
      </button>
    </div>
  `;
  document.body.appendChild(toast);

  // Auto-dismiss after 5 seconds
  setTimeout(() => toast.remove(), 5000);
}
```

---

## Technical Decisions

### Error Categories

We'll categorize errors into types for better handling:

```javascript
const ErrorCategories = {
  DATABASE: 'database',          // Database query failures
  NETWORK: 'network',            // API call failures
  FILE_SYSTEM: 'file_system',    // File operations
  VALIDATION: 'validation',      // Input validation
  PERMISSION: 'permission',      // Access denied
  UNKNOWN: 'unknown',            // Uncategorized
};
```

### Recovery Strategies by Category

| Category | Strategy |
|----------|----------|
| DATABASE | Retry with exponential backoff, fallback to recovery state |
| NETWORK | Retry 3 times, show offline mode message |
| FILE_SYSTEM | Check permissions, offer alternative location |
| VALIDATION | Show form errors, prevent submission |
| PERMISSION | Show permission dialog with instructions |
| UNKNOWN | Log details, show generic error, offer reload |

### Error Message Translation

```javascript
function getUserFriendlyMessage(error) {
  const messages = {
    'SQLITE_BUSY': 'Database is busy. Please try again in a moment.',
    'ENOENT': 'File not found. It may have been moved or deleted.',
    'EACCES': 'Permission denied. Please check file permissions.',
    'FETCH_ERROR': 'Network error. Please check your internet connection.',
    'VALIDATION_ERROR': 'Invalid input. Please check your data and try again.',
  };

  return messages[error.code] || 'An unexpected error occurred. Please try again.';
}
```

---

## Testing Strategy

### Unit Tests

1. **ErrorHandler Tests**
   - Test uncaught exception capture
   - Test unhandled rejection capture
   - Test error logging
   - Test database storage

2. **AutoSave Tests**
   - Test periodic save trigger
   - Test crash detection
   - Test recovery data format
   - Test data restoration

3. **ErrorLogger Tests**
   - Test log file creation
   - Test log rotation
   - Test cleanup of old logs

### Integration Tests

1. **Crash Simulation**
   - Force crash with `process.exit(1)`
   - Verify recovery state saved
   - Verify recovery UI shown on restart

2. **Error Recovery Flow**
   - Trigger various error types
   - Verify retry mechanisms
   - Verify user feedback

---

## Security Considerations

1. **Sensitive Data:** Don't log passwords, API keys, or PII in error logs
2. **Stack Traces:** Sanitize file paths in production (remove user directories)
3. **Log Access:** Restrict log file permissions to current user only
4. **Recovery State:** Encrypt recovery data if it contains sensitive information
5. **External Reporting:** Future Sentry integration must be opt-in with data sanitization

---

## Performance Considerations

1. **Auto-Save Throttling:** 30-second interval prevents performance impact
2. **Log File Size:** Cap at 50MB total, auto-cleanup prevents disk filling
3. **Error Logging:** Async operations don't block main thread
4. **Recovery Data:** Only save critical state, not entire application state

---

## Dependencies

```json
{
  // No new dependencies for basic implementation
  // Future: "@sentry/electron" for production error reporting
}
```

---

## Rollout Plan

### Phase 1: Main Process (Week 1, Days 1-2)
- Implement ErrorHandler class
- Add uncaught exception handlers
- Add unhandled rejection handlers
- Create error database schema
- Test with simulated crashes

### Phase 2: Renderer Process (Week 1, Days 3-4)
- Implement ErrorBoundary class
- Add window error handlers
- Add IPC error reporting
- Create error toast UI
- Test with various error types

### Phase 3: Auto-Save & Recovery (Week 1, Days 5-6)
- Implement AutoSaveService
- Add crash detection logic
- Create recovery modal UI
- Add clean shutdown tracking
- Test crash recovery flow

### Phase 4: Error Logging (Week 1, Day 7)
- Implement ErrorLogger class
- Add log rotation
- Add log cleanup
- Create log viewer (optional)
- Test log management

---

## Success Metrics

- ✅ 0 unhandled crashes in main process
- ✅ 0 unhandled crashes in renderer process
- ✅ 100% of errors logged
- ✅ <5 second auto-save interval impact
- ✅ <1 second crash recovery detection
- ✅ >90% user data recovered after crashes
- ✅ <50MB total log storage used

---

## Future Enhancements

1. **Sentry Integration:** Production error monitoring and alerting
2. **User Feedback:** In-app error reporting with optional user comments
3. **Error Analytics:** Dashboard showing error trends and patterns
4. **Remote Debugging:** Secure remote log access for support
5. **Smart Recovery:** ML-based recovery suggestions based on error patterns

---

## References

- [Electron Error Handling Best Practices](https://www.electronjs.org/docs/latest/tutorial/application-debugging)
- [Node.js Error Handling](https://nodejs.org/api/process.html#process_event_uncaughtexception)
- [Sentry Electron SDK](https://docs.sentry.io/platforms/javascript/guides/electron/)
- [Graceful Shutdown Patterns](https://github.com/nodejs/node/issues/4182)

---

## Approval

**Approved by:** AI Implementation Team  
**Date:** 2026-07-25  
**Review Date:** After Phase 1 implementation completion
