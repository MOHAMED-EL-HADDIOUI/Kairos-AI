# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

### Common Tasks
- **Development server**: `npm run dev` or `npm start` - launches the Electron app
- **Production build**: `npm run build` - creates distributable packages
- **Platform-specific builds**:
  - Windows: `npm run build:win`
  - macOS: `npm run build:mac`
  - Linux: `npm run build:linux`
- **Linting**: `npm run lint` - checks code quality with ESLint
- **Auto-fix lint**: `npm run lint:fix` - automatically fixes ESLint issues
- **Formatting**: `npm run format` - formats code with Prettier
- **Testing**: `npm run test` - runs Vitest unit + integration tests once (does NOT include Playwright e2e — see Testing Approach below)
- **Test watch mode**: `npm run test:watch` - runs tests in watch mode

## Project Architecture

### High-Level Overview
Kairos AI is an Electron desktop application that underwent a major v4.0 architectural overhaul from localStorage-based state management to a production-grade SQLite database with a repository pattern, service layer, and normalized schema.

```
src/
├── main/                     # Electron main process (Node.js)
│   ├── main.js              # App lifecycle, window, IPC handlers, service orchestration
│   ├── preload.js           # Secure bridge exposing window.cvgenie API
│   ├── auth.js              # Authentication service (bcrypt, session management)
│   ├── backup-service.js    # Automatic database backups (scheduled via node-schedule)
│   ├── autosave-service.js  # Autosave coordination
│   ├── error-handler.js     # Global error handling and logging
│   ├── rate-limiter.js      # API rate limiting
│   ├── cost-estimator.js    # Token cost estimation
│   ├── budget-manager.js    # Budget tracking and alerts
│   └── prompt-guard.js      # Prompt injection protection
├── database/                 # SQLite database layer
│   ├── database.js          # KairosDatabase class (better-sqlite3 wrapper)
│   ├── schema.sql           # 22 normalized tables schema definition
│   └── migration-service.js # Migrates localStorage v1/v2/v3 → SQLite
├── repositories/             # Repository pattern (data access layer)
│   ├── base-repository.js   # Abstract base with CRUD + soft delete
│   ├── chat-repository.js   # Chat conversations and messages
│   ├── job-repository.js    # Job applications and career tracking
│   └── settings-repository.js # User settings
├── services/                 # Business logic services
│   ├── logger-service.js    # Structured logging
│   └── migration-service.js # Data migration orchestration
├── design/                   # Centralized design system tokens
│   ├── design-system.js     # Token aggregator and CSS variable applier
│   ├── colors.js            # Brand colors, semantic colors, theme palettes
│   ├── typography.js        # Font stacks, sizes, weights, line heights
│   ├── spacing.js           # Spacing scale (4px base)
│   ├── radius.js            # Border radius tokens
│   └── themes.js            # 12 theme definitions
├── i18n/                     # Internationalization
│   ├── i18n-engine.js       # Language switcher with RTL support
│   ├── en.js                # English dictionary
│   ├── fr.js                # French dictionary
│   └── ar.js                # Arabic dictionary (RTL)
├── renderer/                 # Renderer process (browser environment)
│   ├── components/
│   │   ├── app.js           # Main controller (routing, view orchestration)
│   │   ├── auth-view.js     # Authentication UI
│   │   └── views/           # Feature views (chat, cv-builder, job-tracker, etc.)
│   ├── lib/                 # Client-side libraries
│   │   ├── store.js         # Hybrid store (in-memory cache + SQLite via IPC)
│   │   ├── nim-client.js    # NVIDIA NIM API client
│   │   ├── rag-engine.js    # RAG search engine
│   │   ├── cv-parser.js     # CV/Document parser (PDF, DOCX, MD, JSON)
│   │   ├── latex-templates.js # LaTeX CV templates
│   │   ├── ai-provider-engine.js # Multi-provider AI routing
│   │   ├── theme-engine.js  # Theme management
│   │   └── logger.js        # Client-side logging
│   ├── index.html           # Main HTML entry point
│   └── styles/              # CSS stylesheets
└── tests/                    # Unit tests (Vitest)
```

### Key Architectural Patterns

#### 1. SQLite Database Architecture (v4.0)
- **Database Engine**: `better-sqlite3` with WAL mode, 64MB cache, foreign keys enforced
- **Schema Location**: `src/database/schema.sql` - 22 normalized tables (users, user_settings, job_applications, chat_conversations, chat_messages, models, prompts, projects, documents, knowledge_base, notifications, agents, career_contacts, career_interviews, salary_benchmarks, tasks, marketplace, budget_tracking, rate_limit_tracking, error_logs, backup_history, autosave_history)
- **Initialization**: Database automatically initializes on app start, creates schema if missing
- **Location**: `app.getPath('userData')/kairos.db`
- **Migration**: Automatic migration from localStorage (v1/v2/v3) to SQLite on first launch via `MigrationService` (exists in both `src/database/migration-service.js` for main process and `src/services/migration-service.js` for renderer coordination)

#### 2. Repository Pattern
- **Base Repository**: `src/repositories/base-repository.js` provides CRUD operations, soft delete, UUID generation
- **Specific Repositories**: Extend base for domain-specific queries (chat, jobs, settings)
- **Soft Delete**: All repositories use `deleted_at` column instead of hard deletes
- **Access**: Repositories accessed via `window.cvgenie.db*` methods in renderer process through IPC (exposed via preload.js)

#### 3. Service Layer (Main Process)
Services in `src/main/` handle privileged operations:
- **AuthService**: User authentication, password hashing (bcryptjs), session management
- **BackupService**: Scheduled database backups (daily at 3 AM via node-schedule), retention policy
- **AutoSaveService**: Debounced autosave coordination
- **ErrorHandler**: Global error handling, crash recovery, error logging to database
- **RateLimiter**: API rate limiting to prevent abuse
- **CostEstimator**: Token usage and cost tracking
- **BudgetManager**: Budget alerts and spending limits
- **PromptGuard**: Prompt injection detection and prevention

#### 4. IPC Communication & Security
- **Main Process** (`main.js`): Handles privileged operations (file system, database, secure storage)
- **Preload Script** (`preload.js`): Exposes secure `window.cvgenie` API to renderer
- **Path Validation**: `isPathAllowed()` function restricts file operations to `os.tmpdir()/kairos-ai` only
- **API Key Storage**: Uses Electron's `safeStorage` API for encrypted key storage
- **Context Isolation**: Enabled in webPreferences for security

#### 5. Design System
- **Location**: `src/design/` - centralized design tokens
- **Tokens**: Colors, typography, spacing (4px base), border radius
- **Themes**: 12 built-in themes defined in `themes.js` (cyberpunk-violet, obsidian-gold, emerald-tech, midnight-blue, solarized-dark, nordic-frost, monochrome-pro, tokyo-night, dracula-neo, rose-pine, synthwave-84, high-contrast)
- **Application**: `design-system.js` applies tokens as CSS variables to `:root`
- **Usage**: Components reference CSS variables (e.g., `var(--k-violet)`)

#### 6. Internationalization (i18n)
- **Languages**: English (en), French (fr), Arabic (ar)
- **RTL Support**: Automatic `dir="rtl"` for Arabic via `i18n-engine.js`
- **Storage**: Language preference persisted to user settings
- **Events**: Custom `kairos:languageChange` event for dynamic UI updates

#### 7. View-Based UI Architecture
- **Router**: `app.js` `switchTab()` function handles navigation
- **View Pattern**: Each view is a `window.KairosXxxView` object with a `render(container, state, onNavigate)` method (e.g., `window.KairosHomeView.render()`)
- **Viewport**: Views render into `#kairos-main-viewport` container
- **No Framework**: Vanilla JavaScript with direct DOM manipulation
- **State Management**: Hybrid approach using `store.js` as in-memory cache + SQLite persistence via IPC (transitioning from pure localStorage)

### Important Files & Entry Points

- **Main Entry**: `src/main/main.js` - Electron app setup, database initialization, service orchestration
- **Database Schema**: `src/database/schema.sql` - complete table definitions
- **Database Manager**: `src/database/database.js` - SQLite wrapper class
- **Migration System**: `src/database/migration-service.js` - localStorage → SQLite migration
- **Preload Bridge**: `src/main/preload.js` - secure IPC bridge exposing `window.cvgenie`
- **Renderer Controller**: `src/renderer/components/app.js` - main UI logic, routing
- **HTML Shell**: `src/renderer/index.html` - sidebar, panels, viewport structure
- **Design Tokens**: `src/design/design-system.js` - centralized token aggregator

### Data Flow Patterns

#### Database Operations
1. Renderer calls `window.cvgenie.db.*` methods (exposed via preload)
2. IPC handler in `main.js` receives request
3. Handler calls appropriate repository method
4. Repository executes SQL via `KairosDatabase` class
5. Result returned through IPC back to renderer

#### File Operations
1. Renderer requests file operation via `window.cvgenie.saveFile()` or similar
2. `main.js` validates path with `isPathAllowed()`
3. If allowed, performs operation in temp directory
4. Returns result or error to renderer

#### AI Model Inference
1. View uses `NIMClient` or `AIProviderEngine` to make API call
2. Request goes through rate limiter and cost estimator
3. Budget manager checks if within limits
4. Response streamed back to UI with token tracking

### Testing Approach

There are two separate test suites with different runners:

- **Unit + integration tests (Vitest)**: `tests/*.test.js` (16 files), `tests/integration/*.test.js` (4 files), and `tests/e2e/workflows.test.js` all run under `npm run test` / `npx vitest run`. Note: `workflows.test.js` lives in `tests/e2e/` but is a Vitest file (it imports `vitest`), not a Playwright spec. Tests cover services, repositories, and utilities. Mock external dependencies (fetch, Electron APIs, database). Follow existing patterns in `nim-client.test.js`, `database.test.js`, etc.
  - Run a single file: `npx vitest run tests/<filename>.test.js`
  - Coverage: `npx vitest run --coverage`
- **E2E tests (Playwright)**: `tests/e2e/*.spec.js` (3 files: auth, chat, job-tracker — only `.spec.js` files are Playwright), configured by `playwright.config.js` with `testDir: './tests/e2e'`. These do NOT run under `npm run test` and have no npm script — run them with `npx playwright test` (single spec: `npx playwright test tests/e2e/auth.spec.js`).

### Adding New Features

#### Adding a New View
1. Create view file in `src/renderer/components/views/`
2. Define a `window.KairosXxxView` object with a `render(container, state, onNavigate)` method
3. Add navigation item to `src/renderer/index.html` sidebar
4. Register in `switchTab()` function in `app.js`

#### Adding a New Database Table
1. Add table definition to `src/database/schema.sql`
2. Create repository class extending `base-repository.js`
3. Add IPC handlers in `main.js` to expose repository methods
4. Expose methods via `preload.js` if needed
5. Call from renderer via `window.cvgenie.db.*`

#### Adding a New Service
1. Create service class in `src/main/`
2. Initialize in `main.js` when app starts
3. Add IPC handlers to expose service methods
4. Follow error handling patterns from existing services

### Security Considerations

- **File Access**: Restricted to `os.tmpdir()/kairos-ai` via path validation
- **API Keys**: Stored using Electron's `safeStorage` (OS-level encryption)
- **Context Isolation**: Enabled to prevent renderer from accessing Node.js APIs
- **Prompt Injection**: `PromptGuard` service validates user input before sending to AI
- **SQL Injection**: Parameterized queries used throughout repository layer
- **Authentication**: Password hashing via bcryptjs, session management via AuthService

### Build & Distribution

- **Build Tool**: Electron Builder
- **Configuration**: `package.json` under `"build"` key
- **Output Directory**: `dist/`
- **Windows Targets**: NSIS installer + portable executable
- **Assets**: Bundled from `assets/` directory via `extraResources`
