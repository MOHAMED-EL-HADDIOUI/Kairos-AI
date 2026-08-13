<div align="center">

<img width="140"  alt="Kairos AI Logo" src="https://github.com/user-attachments/assets/dca61e55-d713-48de-bf87-56498dd823d2" />

# Kairos AI

### The Universal AI Desktop Operating System

> *"The right moment, beautifully crafted."*

[![License: MIT](https://img.shields.io/badge/License-MIT-7c3aed.svg)](LICENSE)
[![Electron](https://img.shields.io/badge/Electron-43-6e56cf.svg)](https://www.electronjs.org/)
[![Platforms](https://img.shields.io/badge/Platforms-Windows%20%7C%20macOS%20%7C%20Linux-22c55e.svg)](#-download)
[![Tests](https://img.shields.io/badge/Tests-Vitest%20%E2%9C%93-22c55e.svg)](#-testing)
[![Code Style](https://img.shields.io/badge/Code%20Style-ESLint%20%2B%20Prettier-06b6d4.svg)](#-development)
[![Accessibility](https://img.shields.io/badge/Accessibility-WCAG%20AA-f59e0b.svg)](#-accessibility)
[![i18n](https://img.shields.io/badge/i18n-EN%20%7C%20FR%20%7C%20AR%20(RTL)-a855f7.svg)](#-internationalization)

A production-grade desktop operating system for AI-powered work — unifying multi-provider LLMs, a
local RAG knowledge base, LaTeX document studio, a career CRM, and a focus productivity suite
behind a single, themeable, accessible interface.

[**Download**](https://github.com/MOHAMED-EL-HADDIOUI/Kairos-AI/releases) · [**Features**](#-features) · [**Quick Start**](#-quick-start) · [**Architecture**](#-architecture) · [**Contributing**](#-contributing)

</div>

<img width="692" height="388" alt="Demo" src="https://github.com/user-attachments/assets/cb5e6b62-e41d-4cd9-a07b-7c5b0c5a6e53" />


---

## 📑 Table of Contents

1. [Overview](#-overview)
2. [Features](#-features)
3. [Screenshots](#-screenshots)
4. [Architecture](#-architecture)
5. [Technology Stack](#-technology-stack)
6. [Quick Start](#-quick-start)
7. [Configuration](#-configuration)
8. [Internationalization](#-internationalization)
9. [Accessibility](#-accessibility)
10. [Testing](#-testing)
11. [Build & Distribution](#-build--distribution)
12. [Project Structure](#-project-structure)
13. [Roadmap](#-roadmap)
14. [Contributing](#-contributing)
15. [Security](#-security)
16. [License](#-license)
17. [Author](#-author)

---

## 🧭 Overview

**Kairos AI** is a cross-platform Electron desktop application engineered as a unified control
plane for modern AI-assisted work. It collapses the typical fragmentation between chat clients,
document editors, job trackers, and knowledge bases into one cohesive workspace.

The application is built around five production pillars:

| Pillar                  | What it delivers                                                                         |
| ----------------------- | ---------------------------------------------------------------------------------------- |
| **AI Workspace**        | Multi-provider chat (NVIDIA NIM, DeepSeek, OpenAI, Anthropic, Ollama) with streaming.    |
| **Document Studio**     | LaTeX CV/cover-letter compiler with live PDF preview and multi-format resume parsing.   |
| **Enterprise RAG**      | In-app semantic search across PDF, DOCX, Markdown, HTML, CSV, JSON, TXT.                |
| **Career Hub CRM**      | Visual job pipeline, mock interview simulator, contacts and salary benchmarking.        |
| **Focus Suite**         | Pomodoro timer, task ledger, budgeting, and AI usage analytics.                          |

Everything is persisted in a local **SQLite** database (WAL mode, 22 normalized tables) accessed
through a typed repository layer — your data never leaves the machine unless you explicitly route
a request to a cloud provider.

---

## ✨ Features

### 🤖 AI Workspace

- **Multi-Provider Routing** — pluggable engines for NVIDIA NIM, DeepSeek, OpenAI, Anthropic, and
  Ollama. Switch models mid-session without losing conversation context.
- **Streaming Chat UI** — Markdown rendering with syntax highlighting, copy/retry controls,
  prompt chips, conversation search, and a real-time token pulse indicator.
- **Agent Roster** — 15 specialized agents (Career Coach, Technical Interviewer, LaTeX Specialist,
  ATS Analyst, …) filterable by domain and capability.
- **Prompt Studio** — reusable prompt gallery with `{{variable}}` templates and one-click dispatch.

### 📄 Document Studio

- **LaTeX ModernCV Engine** — Banking ATS, Classic Executive, Casual Clean, Oldstyle Academic,
  Fancy Minimal Pro templates.
- **Live PDF Preview** — side-by-side LaTeX editor and vector-PDF iframe with one-click export.
- **Cover Letter Generator** — tone / length / JD-match sliders, multi-format intake (`.pdf`,
  `.docx`, `.md`, `.json`).
- **CV Parser** — round-trips between LaTeX, JSON, and Markdown representations.

### 🔍 Enterprise RAG

- **Multi-Format Indexer** — chunked ingestion for PDF, DOCX, Markdown, HTML, CSV, JSON, TXT.
- **Semantic Search** — in-app vector similarity with chunk visualizer and per-agent attachment.
- **Local-First** — embeddings and indexes live in the SQLite database; no external vector store.

### 💼 Career Hub CRM

- **Kanban Pipeline** — drag-and-drop stages (Wishlist → Applied → Interviewing → Offer → Rejected)
  with salary badges and interview-date tags.
- **Mock Interview Simulator** — STAR-framework evaluator with technical and behavioral modes.
- **Contacts & Salary Tracker** — recruiter / hiring-manager CRM with offer-comparison metrics.

### 📈 Analytics

- **Custom SVG Visualizations** — weekly token area chart, model-mix donut, application funnel.
- **Usage Metrics** — token velocity, estimated cost savings, ATS-score benchmark.

### 🎨 Theming & Accessibility

- **12 Built-in Themes** — Kairos Dark, Kairos Light, Midnight Deep, OLED Pure Black, Nordic Frost,
  Dracula Gothic, Catppuccin Mocha, Tokyo Night, GitHub Dark, Cyberpunk 2077, Solarized Dark, and
  High Contrast.
- **Design System Tokens** — centralized colors / typography / spacing / radius applied as
  CSS variables.
- **WCAG AA Compliant** — focus rings, ARIA landmarks, full keyboard navigation, and a
  command palette (`Ctrl/⌘ + K`).

### 🛡️ Productivity & Safety

- **Pomodoro & Tasks** — focus timer with task ledger and break reminders.
- **Budget Manager** — per-model token-cost tracking with configurable spend alerts.
- **Rate Limiter & Prompt Guard** — built-in protection against API abuse and prompt injection.
- **Encrypted Local Storage** — API keys are sealed with Electron `safeStorage`
  (OS-level keychain).

---

## 🖼️ Screenshots

> Drop your screenshots into `docs/screenshots/` and reference them here.

<p align="center">
  <em>Coming soon — animated screenshots of the AI workspace, RAG engine, career hub, and theme gallery</em>
</p>

---

## 🏛️ Architecture

```
┌────────────────────────────────────────────────────────────────────────┐
│                          RENDERER PROCESS                              │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐      │
│  │   Chat   │ │ Document │ │   RAG    │ │  Career  │ │  Focus   │      │
│  │   View   │ │  Studio  │ │  Engine  │ │   Hub    │ │  Suite   │      │
│  └────┬─────┘ └────┬─────┘ └────┬─────┘ └────┬─────┘ └────┬─────┘      │
│       └────────────┴────────────┴────────────┴────────────┘            │
│                       View Controller (app.js)                         │
│                                  │                                     │
│                          Store (cache + IPC)                           │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │ contextBridge
┌──────────────────────────────────┴─────────────────────────────────────┐
│                          MAIN PROCESS                                  │
│   ┌─────────┐  ┌──────────┐  ┌─────────┐  ┌──────────┐  ┌─────────┐     │
│   │   AI    │  │   Auth   │  │ Backup  │  │  Rate    │  │  Prompt │     │
│   │ Router  │  │ Service  │  │ Service │  │ Limiter  │  │  Guard  │     │
│   └────┬────┘  └────┬─────┘  └────┬────┘  └────┬─────┘  └────┬────┘     │
│        └────────────┴─────────────┴────────────┴─────────────┘          │
│                          Repository Layer                              │
│   ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐                   │
│   │   Chat   │ │   Job    │ │ Settings │ │  Base    │ … (22 tables)    │
│   └──────────┘ └──────────┘ └──────────┘ └──────────┘                   │
│                          SQLite (WAL)                                  │
└────────────────────────────────────────────────────────────────────────┘
```

### Data Flow

1. **Renderer** invokes a method on `window.cvgenie.*` (exposed via `preload.js`).
2. **IPC handler** in `main.js` validates and dispatches the request.
3. **Service / Repository** executes the operation against the typed data layer.
4. **SQLite** persists the result; the response is serialized back to the renderer.

---

## 🧪 Technology Stack

| Layer                  | Tech                                                                  |
| ---------------------- | --------------------------------------------------------------------- |
| **Runtime**            | Electron 43, Node.js ≥ 18                                             |
| **UI**                 | Vanilla JavaScript (ES6+), Custom Design Tokens, CSS variables        |
| **Local DB**           | `better-sqlite3` (WAL mode, foreign keys, 64 MB cache)                 |
| **Encryption**         | `bcryptjs` (auth), Electron `safeStorage` (API keys)                  |
| **Document Parsing**   | `mammoth` (DOCX), `pdfjs-dist` (PDF)                                  |
| **Scheduling**         | `node-schedule` (backups, autosave)                                   |
| **Testing**            | Vitest (unit + integration), Playwright (E2E)                         |
| **Quality**            | ESLint, Prettier                                                      |
| **Distribution**       | electron-builder (NSIS + portable for Windows, DMG for macOS, AppImage for Linux) |

---

## 🚀 Quick Start

### Option 1 — Download a Pre-Built Release (Recommended)

Grab the latest build from the [Releases](https://github.com/MOHAMED-EL-HADDIOUI/Kairos-AI/releases) page:

| Platform | Artifact                          | Notes                                  |
| -------- | --------------------------------- | -------------------------------------- |
| Windows  | `Kairos AI Setup x.y.z.exe`       | NSIS installer with auto-update        |
| Windows  | `Kairos AI x.y.z.exe`             | Portable, no install required          |
| macOS    | `Kairos AI-x.y.z.dmg`             | Universal (Intel + Apple Silicon)      |
| Linux    | `Kairos AI-x.y.z.AppImage`        | Runs on most distributions             |

### Option 2 — Run from Source

#### Prerequisites

- **Node.js** ≥ 18 (LTS recommended)
- **npm** ≥ 9
- A C/C++ toolchain (required by `better-sqlite3`)

#### Clone & Install

```bash
git clone https://github.com/MOHAMED-EL-HADDIOUI/Kairos-AI.git
cd Kairos-AI
npm install
npm run dev          # launches the Electron app in development mode
```

#### First-Run Setup

1. Create a local account (credentials are hashed with bcrypt and stored locally).
2. Open **Settings → Providers** and add at least one API key
   (NVIDIA NIM recommended for best UX).
3. (Optional) Drop documents into the **Knowledge Base** to enable RAG.

---

## ⚙️ Configuration

Kairos AI stores configuration in the OS-standard user-data directory:

| OS      | Path                                                    |
| ------- | ------------------------------------------------------- |
| Windows | `%APPDATA%\Kairos AI\kairos.db`                         |
| macOS   | `~/Library/Application Support/Kairos AI/kairos.db`     |
| Linux   | `~/.config/Kairos AI/kairos.db`                         |

Backups live in `backups/` next to the database (daily at 03:00 by default,
7-day retention). All API keys are encrypted with Electron `safeStorage`
before persistence.

---

## 🌍 Internationalization

Kairos AI ships with first-class i18n support:

- **English** (default)
- **French** (`fr`)
- **Arabic** (`ar`) — full RTL layout

Language preference is persisted per-user and switches the UI instantly without a reload
(custom `kairos:languageChange` event). Translations live under `src/i18n/`.

---

## ♿ Accessibility

- **WCAG 2.1 AA** color contrast across all 12 themes.
- **Keyboard-first navigation** — every interactive surface is reachable via `Tab`, `Shift+Tab`,
  `Enter`, `Space`, and `Esc`.
- **`:focus-visible`** rings on all focusable elements (no keyboard-trap regressions).
- **ARIA landmarks** (`role`, `aria-label`, `aria-live`) on dynamic regions.
- **Reduced-motion** support — animations respect `prefers-reduced-motion`.

---

## 🧪 Testing

```bash
npm test              # Vitest — unit + integration suite
npm run test:watch    # Watch mode
npm run lint          # ESLint
npm run lint:fix      # Auto-fix lint issues
npm run format        # Prettier
```

End-to-end coverage with Playwright lives in `tests/e2e/` and is run separately:

```bash
npx playwright test
```

---

## 📦 Build & Distribution

Cross-platform builds are driven by **electron-builder**:

```bash
npm run build         # Build for the host platform
npm run build:win     # Windows (NSIS + portable)
npm run build:mac     # macOS (DMG, universal)
npm run build:linux   # Linux (AppImage)
```

Artifacts land in `dist/`. Auto-update is wired through GitHub Releases — push a tag and
`electron-updater` will deliver the new build to existing users.

---

## 🗂️ Project Structure

```
Kairos-AI/
├── src/
│   ├── main/                # Electron main process
│   │   ├── main.js          #   App lifecycle, IPC, orchestration
│   │   ├── preload.js       #   Secure contextBridge (window.cvgenie)
│   │   ├── auth.js          #   bcrypt + session management
│   │   ├── backup-service.js
│   │   ├── autosave-service.js
│   │   ├── error-handler.js
│   │   ├── rate-limiter.js
│   │   ├── cost-estimator.js
│   │   ├── budget-manager.js
│   │   └── prompt-guard.js
│   ├── database/            # SQLite layer
│   │   ├── database.js      #   better-sqlite3 wrapper (WAL)
│   │   ├── schema.sql       #   22 normalized tables
│   │   └── migration-service.js
│   ├── repositories/        # Repository pattern
│   │   ├── base-repository.js
│   │   ├── chat-repository.js
│   │   ├── job-repository.js
│   │   └── settings-repository.js
│   ├── design/              # Centralized design tokens
│   ├── i18n/                # EN / FR / AR dictionaries
│   └── renderer/            # Renderer process
│       ├── components/      #   Views + controllers
│       ├── lib/             #   NIM client, RAG engine, parser, …
│       ├── styles/          #   CSS
│       └── index.html
├── assets/                  # Icons, logos, static media
├── docs/                    # Additional documentation
├── tests/                   # Vitest + Playwright suites
├── scripts/                 # Build / utility scripts
└── package.json
```

---

## 🛣️ Roadmap

- [ ] Cloud sync opt-in (encrypted, user-controlled keys)
- [ ] Plugin SDK for third-party agents
- [ ] Voice input via Whisper NIM
- [ ] Mobile companion (read-only viewer)
- [ ] Multi-profile workspace

See the [open issues](https://github.com/MOHAMED-EL-HADDIOUI/Kairos-AI/issues) for the full backlog.

---

## 🤝 Contributing

Contributions are welcome. Please:

1. **Fork** the repository and create a feature branch (`git checkout -b feat/amazing-thing`).
2. **Lint & test** before pushing:
   ```bash
   npm run lint
   npm test
   ```
3. **Commit** with a Conventional Commits message (`feat:`, `fix:`, `docs:`, …).
4. Open a **Pull Request** with a clear description and screenshots for UI changes.

Bug reports and feature requests: [open an issue](https://github.com/MOHAMED-EL-HADDIOUI/Kairos-AI/issues/new).

---

## 🔐 Security

- API keys are encrypted at rest via Electron `safeStorage` (OS keychain).
- All SQL queries are **parameterized** (no string concatenation).
- File operations are sandboxed to `os.tmpdir()/kairos-ai`.
- `PromptGuard` inspects outbound prompts for known injection patterns.
- Renderer runs with **context isolation** and `nodeIntegration: false`.

Please report vulnerabilities privately via [email](mailto:mohamedelhaddioui99@gmail.com).

---

## 📜 License

Released under the [MIT License](LICENSE). © Mohamed El Haddioui.

---

## 👤 Author

**Mohamed El Haddioui**

<div align="left">

[![Portfolio](https://img.shields.io/badge/Portfolio-mohamedelhaddioui.netlify.app-7c3aed)](https://mohamedelhaddioui.netlify.app/)
[![Hugging Face](https://img.shields.io/badge/HuggingFace-@mohamedelhaddioui-ff9a00)](https://huggingface.co/mohamedelhaddioui)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-Mohamed%20El%20Haddioui-0a66c2)](https://www.linkedin.com/in/mohamed-el-haddioui-ba8ba8170/)
[![GitHub](https://img.shields.io/badge/GitHub-@MOHAMED--EL--HADDIOUI-181717)](https://github.com/MOHAMED-EL-HADDIOUI)
[![Email](https://img.shields.io/badge/Email-mohamedelhaddioui99%40gmail.com-ea4335)](mailto:mohamedelhaddioui99@gmail.com)

</div>

---

<div align="center">
<sub>If Kairos AI saves you time, consider starring the repo ⭐ — it helps more people find it</sub>
</div>
