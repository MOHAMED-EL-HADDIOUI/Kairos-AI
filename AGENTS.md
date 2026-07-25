# AGENTS.md

Compact guidance for AI agents working in this Electron desktop app.

## Architecture

**Vanilla JS, no framework.** Renderer code uses IIFE patterns with globals on `window`. All view modules are loaded via `<script>` tags in `src/renderer/index.html` and registered as `window.*View` globals. There are no ES modules in the renderer — `import`/`export` do not work there.

**Two processes:**
- `src/main/main.js` — Node.js/Electron main process (CJS with `require`)
- `src/renderer/` — Browser renderer (ES6+ but `<script>` loaded, no bundler)

**IPC bridge:** `src/main/preload.js` exposes `window.cvgenie` via `contextBridge`. Renderer must call `window.cvgenie.*` for any privileged operation (file I/O, API key storage, LaTeX compilation). Direct `require` or `fs` access from renderer is forbidden by CSP.

**State:** `Store` class (`src/renderer/lib/store.js`) wraps localStorage. All views read/write through it. The `state` object is passed to view `render()` calls.

**Routing:** `switchTab()` in `app.js` (line ~110) is a giant switch statement dispatching to `window.*View.render(dom.mainViewport, state, switchTab)`. Adding a new view requires: (1) create view file in `src/renderer/components/views/`, (2) add `<script>` tag in `index.html`, (3) add case in `switchTab()`, (4) add sidebar nav item in `index.html`.

## Commands

```bash
npm run dev          # Start Electron dev
npm test             # Run Vitest (no config file — uses defaults)
npm run lint         # ESLint (flat config, eslint.config.js)
npm run lint:fix     # Auto-fix lint issues
npm run format       # Prettier
npm run build        # Electron Builder output to dist/
```

Single test file: `npx vitest run tests/<name>.test.js`

## Linting & Style

ESLint flat config (`eslint.config.js`) with `eslint-config-prettier`. Key rules:
- `semi: always`, `quotes: single`, `eqeqeq: always`, `no-var: error`
- `no-unused-vars` is **off** for `src/renderer/views/`, `src/renderer/lib/`, and `tests/` (globals are declared in eslint config, not imported)
- Main process files (`src/main/`) use CJS globals (`require`, `__dirname`, `process`)

Prettier: single quotes, trailing commas (es5), 100 print width, 2-space indent.

## Testing

Vitest (no `vitest.config.js` — uses defaults). 7 test files in `tests/` covering service classes. Tests mock Electron APIs and `fetch`. Tests use ES module syntax (`import`) even though renderer code does not — Vitest handles the difference.

**Critical quirk:** Renderer lib files are NOT ES modules. Tests load them via `new Function()` or `fs.readFileSync` + eval to extract the global. See `tests/nim-client.test.js` for the pattern.

## Security Constraints

- File operations restricted to `os.tmpdir()/kairos-ai` via `isPathAllowed()` in `main.js`
- API keys stored via Electron `safeStorage` (not plaintext localStorage)
- CSP in `index.html` restricts `connect-src` to `https://integrate.api.nvidia.com` and `http://localhost:11434`
- Never add new IPC handlers without path validation

## Gotchas

- No framework = no virtual DOM. Views manipulate DOM directly. Follow existing patterns in `views/*.js`.
- View files use IIFE `(function() { ... })()` pattern and assign to `window.*`.
- `app.js` DOM queries are cached at load time in the `dom` object. New views must be accessed via `dom.mainViewport` or queried fresh.
- Build output goes to `dist/`. The `dist/` directory is gitignored.
- `electron-store` is used only in main process (`main.js`). Renderer uses localStorage via `Store` class.
