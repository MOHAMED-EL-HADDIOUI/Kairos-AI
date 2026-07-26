# ADR 001: SQLite Migration from localStorage

**Date:** 2025-01-25  
**Status:** In Progress  
**Context:** Phase 1, Item 1 - Critical Blocker

## Decision

Replace localStorage-based persistence with production-grade SQLite database using `better-sqlite3`.

## Rationale

**Problems with localStorage:**
- 5-10MB quota limit
- No relational integrity
- No transactions
- Synchronous blocking I/O
- Can be cleared by browser/OS
- No schema validation
- Poor query performance (O(n) scans)

**Benefits of SQLite:**
- Unlimited storage (file-based)
- ACID transactions
- Foreign keys & constraints
- Indexed queries
- Reliable persistence
- Industry standard

## Architecture

```
Main Process (Node.js)
├── KairosDatabase (database.js)
│   ├── better-sqlite3 connection
│   ├── Schema initialization from schema.sql
│   ├── query() - SELECT operations
│   ├── run() - INSERT/UPDATE/DELETE
│   ├── transaction() - Batch operations
│   └── backup() - Database backup
├── MigrationService (migration-service.js)
│   ├── Reads localStorage data from renderer
│   ├── Migrates to SQLite tables
│   └── Marks migration complete
└── IPC Handlers (main.js)
    ├── db:query
    ├── db:run
    ├── db:transaction
    └── db:backup

Renderer Process
└── Store (store.js) - Modified
    ├── Uses IPC for persistence
    ├── Maintains in-memory cache
    └── Backward compatible API
```

## Database Schema (v1.0)

### Core Tables
- `users` - User accounts (multi-user ready)
- `user_settings` - Per-user preferences & API keys
- `schema_version` - Migration tracking

### Feature Tables
- `job_applications` - Job tracking
- `chat_conversations` + `chat_messages` - AI chat history
- `documents` - Document management
- `knowledge_base` - RAG indexed content
- `prompts` - Prompt library
- `agents` - AI agents
- `career_contacts` - Professional network
- `career_interviews` - Interview tracking
- `api_usage` - Usage & cost tracking
- `tasks` - Task management
- `notifications` - User notifications
- `projects` - Project tracking

## Implementation Steps

### ✅ Completed
1. Installed `better-sqlite3` dependency
2. Created `src/database/schema.sql` with full schema (v1.0)
3. Created `src/database/database.js` - Main database class
4. Created `src/database/migration-service.js` - localStorage migration logic

### 🔄 Next Steps
5. Update `src/main/preload.js` - Add IPC bridge methods
6. Update `src/main/main.js` - Initialize DB & migration, add IPC handlers
7. Refactor `src/renderer/lib/store.js` - Use IPC instead of localStorage
8. Test migration with existing localStorage data
9. Add database tests
10. Update documentation

## Migration Strategy

**On First Launch:**
1. Main process initializes SQLite database
2. Main process requests localStorage data from renderer via IPC
3. MigrationService processes data and inserts into SQLite
4. Migration flag file created (`.migration_complete_v3.1`)
5. Subsequent launches skip migration

**Data Mapping:**
- All collections maintain same IDs for backward compatibility
- Default user (id=1) created for single-user migration
- JSON arrays stored as TEXT (tags, history, etc.)
- Timestamps converted to Unix epoch integers

## Risks & Mitigation

| Risk | Mitigation |
|------|------------|
| Migration fails mid-process | Use transactions, rollback on error |
| Data loss during migration | Create backup before migration |
| Performance degradation | Add indexes, use WAL mode |
| Schema changes breaking old data | Version tracking, migrations |

## Files Changed

### New Files
- `src/database/schema.sql`
- `src/database/migration-service.js`
- `docs/adr/001-sqlite-migration.md`

### Modified Files
- `src/database/database.js` (complete rewrite)
- `package.json` (added better-sqlite3 dependency)

### Pending Modifications
- `src/main/main.js` - Add DB initialization & IPC handlers
- `src/main/preload.js` - Add contextBridge methods
- `src/renderer/lib/store.js` - Refactor to use IPC
- `tests/` - Add database tests

## Success Criteria

- ✅ better-sqlite3 installed
- ✅ Schema defined with all tables
- ✅ Database class with query/run/transaction methods
- ✅ Migration service implemented
- ⏳ IPC handlers connected
- ⏳ Store refactored to use IPC
- ⏳ Migration tested with real data
- ⏳ All existing tests passing
- ⏳ New database tests added

## Next ADR

ADR 002: Authentication & Multi-User Support (Phase 1, Item 2)
