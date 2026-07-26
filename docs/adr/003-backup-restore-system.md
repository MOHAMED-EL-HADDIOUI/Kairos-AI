# ADR 003: Automatic Backup & Restore System

**Date:** 2025-01-25  
**Status:** Proposed  
**Context:** Phase 1, Item 3 — Critical Blocker

---

## Problem Statement

Kairos AI currently has no data backup mechanism:
- User data loss on corruption or accidental deletion is unrecoverable
- No way to export/import data for migration
- No protection against critical operations
- Users cannot restore to previous state
- High risk for production use

**Audit Findings:**
- **DATA-01 (CRITICAL):** No backups — data loss on cache clear is unrecoverable
- **DATA-02 (CRITICAL):** Unrecoverable data loss risk
- **Phase 1, Item 3:** Must implement before production deployment

---

## Decision

Implement **automatic backup system** with manual restore capabilities:

### Architecture

```
┌─────────────────────────────────────────────────────────┐
│  Backup Strategy                                        │
│                                                         │
│  1. Daily Auto-Backup (scheduled)                      │
│     - Runs daily at configured time                    │
│     - Full SQLite database copy                        │
│     - Compressed with gzip                             │
│                                                         │
│  2. Manual Backup (user-triggered)                     │
│     - Settings → Data & Privacy → Create Backup        │
│     - Export full database + metadata                  │
│                                                         │
│  3. Pre-Operation Backup (before critical ops)         │
│     - Before user deletion                             │
│     - Before bulk data operations                      │
│     - Before schema migrations                         │
│                                                         │
│  4. Backup on App Quit                                 │
│     - Optional (configurable)                          │
│     - Quick backup before closing                      │
└─────────────────────────────────────────────────────────┘
```

### Features

1. **Automatic Backups**
   - Scheduled daily backups (default: 2 AM local time)
   - Configurable frequency (daily, weekly, on-quit)
   - Keep last N backups (default: 30)
   - Auto-cleanup of old backups

2. **Backup Storage**
   - Location: `userData/backups/`
   - Format: `backup_YYYYMMDD_HHMMSS.db.gz`
   - Compressed with gzip (60-80% size reduction)
   - Metadata file: `backup_YYYYMMDD_HHMMSS.meta.json`

3. **Metadata**
   ```json
   {
     "timestamp": 1706198400,
     "date": "2025-01-25T02:00:00.000Z",
     "type": "automatic|manual|pre-operation|on-quit",
     "trigger": "scheduled|user|system",
     "database_size": 5242880,
     "compressed_size": 1048576,
     "user_count": 3,
     "record_counts": {
       "job_applications": 42,
       "chat_conversations": 15,
       "documents": 8
     },
     "schema_version": 1,
     "app_version": "1.0.0"
   }
   ```

4. **Restore Capabilities**
   - View all available backups
   - Preview backup metadata before restore
   - Restore from backup (overwrites current DB)
   - Import from external backup file
   - Confirmation dialogs for destructive operations

5. **Export/Import**
   - Export full database to user-chosen location
   - Export as uncompressed .db or compressed .db.gz
   - Import from exported file
   - Cross-computer compatibility

---

## Implementation Plan

### Phase 1: Core Backup Service (Week 1, Day 1-2)

#### 1.1 Backup Service (`src/main/backup-service.js`)

```javascript
class BackupService {
  constructor(database, userDataPath) {
    this.db = database;
    this.userDataPath = userDataPath;
    this.backupDir = path.join(userDataPath, 'backups');
    this.config = {
      enabled: true,
      frequency: 'daily', // 'daily', 'weekly', 'on-quit'
      time: '02:00', // HH:mm 24-hour format
      keepCount: 30,
      backupOnQuit: false,
    };
  }

  // Create backup
  async createBackup(type = 'manual', metadata = {}) {
    const timestamp = Date.now();
    const dateStr = new Date(timestamp).toISOString().replace(/[:.]/g, '-').split('T')[0];
    const timeStr = new Date(timestamp).toTimeString().split(' ')[0].replace(/:/g, '');
    const filename = `backup_${dateStr}_${timeStr}.db`;
    const compressedFilename = `${filename}.gz`;
    const backupPath = path.join(this.backupDir, filename);
    const compressedPath = path.join(this.backupDir, compressedFilename);
    
    // Ensure backup directory exists
    await fs.promises.mkdir(this.backupDir, { recursive: true });
    
    // Create backup using database.backup()
    await this.db.backup(backupPath);
    
    // Compress backup
    await this._compressFile(backupPath, compressedPath);
    
    // Delete uncompressed backup
    await fs.promises.unlink(backupPath);
    
    // Collect metadata
    const stats = await fs.promises.stat(compressedPath);
    const recordCounts = await this._getRecordCounts();
    
    const meta = {
      timestamp,
      date: new Date(timestamp).toISOString(),
      type,
      trigger: metadata.trigger || 'user',
      database_size: (await fs.promises.stat(this.db.path)).size,
      compressed_size: stats.size,
      user_count: recordCounts.users,
      record_counts: recordCounts,
      schema_version: await this._getSchemaVersion(),
      app_version: app.getVersion(),
      ...metadata,
    };
    
    // Save metadata
    const metaPath = path.join(this.backupDir, `backup_${dateStr}_${timeStr}.meta.json`);
    await fs.promises.writeFile(metaPath, JSON.stringify(meta, null, 2));
    
    // Cleanup old backups
    await this._cleanupOldBackups();
    
    return { success: true, path: compressedPath, metadata: meta };
  }

  // List all backups
  async listBackups() {
    const files = await fs.promises.readdir(this.backupDir);
    const backups = [];
    
    for (const file of files) {
      if (file.endsWith('.meta.json')) {
        const metaPath = path.join(this.backupDir, file);
        const meta = JSON.parse(await fs.promises.readFile(metaPath, 'utf-8'));
        const backupFile = file.replace('.meta.json', '.db.gz');
        const backupPath = path.join(this.backupDir, backupFile);
        
        if (await fs.promises.access(backupPath).then(() => true).catch(() => false)) {
          backups.push({
            filename: backupFile,
            path: backupPath,
            metadata: meta,
          });
        }
      }
    }
    
    // Sort by timestamp descending (newest first)
    backups.sort((a, b) => b.metadata.timestamp - a.metadata.timestamp);
    
    return backups;
  }

  // Restore from backup
  async restoreFromBackup(backupPath) {
    // Decompress backup
    const tempPath = path.join(os.tmpdir(), `kairos-restore-${Date.now()}.db`);
    await this._decompressFile(backupPath, tempPath);
    
    // Close current database
    this.db.close();
    
    // Replace current database with backup
    await fs.promises.copyFile(tempPath, this.db.path);
    
    // Clean up temp file
    await fs.promises.unlink(tempPath);
    
    // Reinitialize database
    this.db.init();
    
    return { success: true };
  }

  // Delete old backups (keep only last N)
  async _cleanupOldBackups() {
    const backups = await this.listBackups();
    
    if (backups.length > this.config.keepCount) {
      const toDelete = backups.slice(this.config.keepCount);
      
      for (const backup of toDelete) {
        await fs.promises.unlink(backup.path);
        const metaPath = backup.path.replace('.db.gz', '.meta.json');
        await fs.promises.unlink(metaPath);
      }
    }
  }

  // Compress file with gzip
  async _compressFile(inputPath, outputPath) {
    const gzip = zlib.createGzip();
    const input = fs.createReadStream(inputPath);
    const output = fs.createWriteStream(outputPath);
    
    return new Promise((resolve, reject) => {
      input.pipe(gzip).pipe(output);
      output.on('finish', resolve);
      output.on('error', reject);
    });
  }

  // Decompress gzip file
  async _decompressFile(inputPath, outputPath) {
    const gunzip = zlib.createGunzip();
    const input = fs.createReadStream(inputPath);
    const output = fs.createWriteStream(outputPath);
    
    return new Promise((resolve, reject) => {
      input.pipe(gunzip).pipe(output);
      output.on('finish', resolve);
      output.on('error', reject);
    });
  }

  // Get record counts for metadata
  async _getRecordCounts() {
    const tables = [
      'users', 'job_applications', 'chat_conversations',
      'chat_messages', 'documents', 'prompts', 'agents',
      'tasks', 'notifications', 'projects'
    ];
    
    const counts = {};
    for (const table of tables) {
      const result = await this.db.query(`SELECT COUNT(*) as count FROM ${table}`);
      counts[table] = result.rows[0].count;
    }
    
    return counts;
  }

  // Get schema version
  async _getSchemaVersion() {
    const result = await this.db.query(
      'SELECT version FROM schema_version ORDER BY version DESC LIMIT 1'
    );
    return result.rows[0]?.version || 0;
  }

  // Schedule automatic backups
  scheduleBackups() {
    if (!this.config.enabled) return;
    
    const schedule = require('node-schedule');
    
    // Parse time (HH:mm)
    const [hour, minute] = this.config.time.split(':').map(Number);
    
    // Schedule daily at specified time
    const rule = new schedule.RecurrenceRule();
    rule.hour = hour;
    rule.minute = minute;
    
    this.scheduledJob = schedule.scheduleJob(rule, async () => {
      console.log('[Backup] Running scheduled backup...');
      try {
        await this.createBackup('automatic', { trigger: 'scheduled' });
        console.log('[Backup] Scheduled backup completed');
      } catch (error) {
        console.error('[Backup] Scheduled backup failed:', error);
      }
    });
  }

  // Cancel scheduled backups
  cancelScheduledBackups() {
    if (this.scheduledJob) {
      this.scheduledJob.cancel();
      this.scheduledJob = null;
    }
  }
}
```

#### 1.2 Main Process Integration (`src/main/main.js`)

```javascript
const BackupService = require('./backup-service');

const backupService = new BackupService(db, app.getPath('userData'));

// Schedule automatic backups
app.whenReady().then(() => {
  backupService.scheduleBackups();
});

// Backup on quit (if enabled)
app.on('before-quit', async () => {
  if (backupService.config.backupOnQuit) {
    await backupService.createBackup('on-quit', { trigger: 'app-quit' });
  }
});

// IPC handlers
ipcMain.handle('backup:create', async () => {
  return await backupService.createBackup('manual', { trigger: 'user' });
});

ipcMain.handle('backup:list', async () => {
  return await backupService.listBackups();
});

ipcMain.handle('backup:restore', async (_, backupPath) => {
  return await backupService.restoreFromBackup(backupPath);
});

ipcMain.handle('backup:export', async (_, destPath) => {
  // Export database to user-chosen location
  return await db.backup(destPath);
});

ipcMain.handle('backup:import', async (_, sourcePath) => {
  return await backupService.restoreFromBackup(sourcePath);
});

ipcMain.handle('backup:getConfig', async () => {
  return backupService.config;
});

ipcMain.handle('backup:setConfig', async (_, config) => {
  Object.assign(backupService.config, config);
  backupService.cancelScheduledBackups();
  if (config.enabled) {
    backupService.scheduleBackups();
  }
  return { success: true };
});
```

---

### Phase 2: UI Integration (Week 1, Day 3)

#### 2.1 Settings View — Backup Section

Add to settings view:

```javascript
function renderBackupSection() {
  return `
    <div class="settings-section-content">
      <div class="section-header">
        <div class="section-icon blue">💾</div>
        <div>
          <h2 class="section-title">Backup & Restore</h2>
          <p class="section-description">Protect your data with automatic backups</p>
        </div>
      </div>

      <!-- Automatic Backups -->
      <div class="settings-group">
        <h3 class="group-title">Automatic Backups</h3>
        
        <div class="form-row">
          <label>
            <input type="checkbox" id="backup-enabled" checked />
            Enable automatic backups
          </label>
        </div>
        
        <div class="form-row">
          <label for="backup-frequency">Frequency</label>
          <select id="backup-frequency">
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
          </select>
        </div>
        
        <div class="form-row">
          <label for="backup-time">Time</label>
          <input type="time" id="backup-time" value="02:00" />
        </div>
        
        <div class="form-row">
          <label for="backup-keep-count">Keep last</label>
          <input type="number" id="backup-keep-count" value="30" min="1" max="365" />
          <small>backups</small>
        </div>
        
        <div class="form-row">
          <label>
            <input type="checkbox" id="backup-on-quit" />
            Backup on app quit
          </label>
        </div>
        
        <button class="btn btn-primary" id="btn-save-backup-config">Save Settings</button>
      </div>

      <!-- Manual Backup -->
      <div class="settings-group">
        <h3 class="group-title">Manual Backup</h3>
        <button class="btn btn-primary" id="btn-create-backup">
          💾 Create Backup Now
        </button>
      </div>

      <!-- Restore -->
      <div class="settings-group">
        <h3 class="group-title">Restore from Backup</h3>
        <button class="btn btn-outline" id="btn-view-backups">
          📋 View Available Backups
        </button>
      </div>

      <!-- Export/Import -->
      <div class="settings-group">
        <h3 class="group-title">Export & Import</h3>
        <div style="display: flex; gap: var(--sp-2);">
          <button class="btn btn-outline" id="btn-export-db">
            ⬆️ Export Database
          </button>
          <button class="btn btn-outline" id="btn-import-db">
            ⬇️ Import Database
          </button>
        </div>
      </div>
    </div>
  `;
}
```

#### 2.2 Backup List Modal

```javascript
async function showBackupListModal() {
  const backups = await window.cvgenie.backup.list();
  
  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal-container">
      <div class="modal-header">
        <h2>Available Backups</h2>
        <button class="modal-close">&times;</button>
      </div>
      <div class="modal-body">
        ${backups.length === 0 ? '<p>No backups available</p>' : ''}
        <div class="backup-list">
          ${backups.map(b => `
            <div class="backup-item">
              <div class="backup-info">
                <div class="backup-date">${formatDate(b.metadata.timestamp)}</div>
                <div class="backup-type">${b.metadata.type}</div>
                <div class="backup-size">${formatBytes(b.metadata.compressed_size)}</div>
                <div class="backup-records">${b.metadata.user_count} users, ${Object.values(b.metadata.record_counts).reduce((a,b)=>a+b,0)} records</div>
              </div>
              <button class="btn btn-sm btn-primary" data-backup-path="${b.path}">
                Restore
              </button>
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;
  
  document.body.appendChild(modal);
  
  // Event listeners
  modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
  modal.querySelectorAll('[data-backup-path]').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const path = e.target.dataset.backupPath;
      if (confirm('Restore from this backup? Current data will be replaced. App will restart.')) {
        await window.cvgenie.backup.restore(path);
        window.location.reload();
      }
    });
  });
}
```

---

## Testing Strategy

### Unit Tests
- Backup creation (manual, automatic, pre-operation)
- Backup compression/decompression
- Metadata generation
- Backup listing
- Old backup cleanup
- Restore functionality

### Integration Tests
- Full backup → restore cycle
- Export → import workflow
- Scheduled backup execution

### Manual Testing
1. Create backup manually
2. Wait for scheduled backup (or trigger manually)
3. Delete some data
4. Restore from backup → data restored
5. Export database → import on different machine

---

## Success Criteria

- ✅ Automatic daily backups working
- ✅ Manual backup creation
- ✅ Backup listing and metadata display
- ✅ Restore from backup (with confirmation)
- ✅ Export/import database files
- ✅ Old backup cleanup (keep last 30)
- ✅ Backup on app quit (optional)
- ✅ Compression (gzip) working
- ✅ All tests passing
- ✅ No data loss on restore

---

## Dependencies

- `node-schedule` - Cron-like job scheduling
- Native Node.js `zlib` module (already available)

---

## Future Enhancements (Phase 3+)

- Incremental backups (only changed data)
- Cloud backup integration (Dropbox, Google Drive)
- Backup encryption (password-protected)
- Differential backups (track changes since last backup)
- Backup verification (integrity checks)
- Multi-device sync via cloud backups
- Backup to external drives (USB)
- Scheduled restore testing

---

**Status:** Ready for implementation  
**Next:** Create `src/main/backup-service.js`
