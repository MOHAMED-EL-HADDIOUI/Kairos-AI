<div align="center">

<img src="assets/kairos-logo.png" alt="Kairos AI Logo" width="120" style="border-radius: 16px; box-shadow: 0 8px 32px rgba(124, 58, 237, 0.4);" />

# Kairos AI — Universal AI Desktop Operating System

**"The right moment, beautifully crafted."**

[![License: MIT](https://img.shields.io/badge/License-MIT-purple.svg)](LICENSE)
[![Electron](https://img.shields.io/badge/Electron-28.0-7c3aed.svg)](https://www.electronjs.org/)
[![Vitest](https://img.shields.io/badge/Tests-88%20Passed-22c55e.svg)](tests/)
[![ESLint](https://img.shields.io/badge/Code%20Style-ESLint%20%2B%20Prettier-06b6d4.svg)](.eslintrc)
[![WCAG AA](https://img.shields.io/badge/Accessibility-WCAG%20AA-f59e0b.svg)](#accessibility--motion-system)

Kairos AI is a world-class, enterprise-grade AI Desktop Operating System featuring multi-provider LLMs (NVIDIA NIM, DeepSeek, OpenAI, Anthropic, Ollama), in-browser RAG Knowledge Base, LaTeX Resume Studio, Career CRM Pipeline, Focus Productivity Suite, and 12 built-in themes.

---

</div>

## ✨ Key Features

### 🤖 AI Workspace & Multi-Model Engine
- **NVIDIA NIM & Local Inference**: Connect to high-performance cloud APIs or local Ollama engines (`http://localhost:11434`).
- **AI Chat Workspace**: Markdown code syntax highlighting, 1-click copy/retry buttons, prompt suggestion chips, conversation search, and real-time streaming pulse indicator.
- **AI Agents Roster**: 15 specialized agents (Career Coach, Technical Interviewer, LaTeX Specialist, ATS Analyst) filtered by domain.
- **Prompt Studio**: Reusable prompt gallery with variable template tags (`{{job_title}}`) and quick dispatch.

### 📄 Resume Studio & Cover Letter Engine
- **LaTeX ModernCV Compiler**: Multi-template renderer (Banking ATS Standard, Classic Executive, Casual Clean, Oldstyle Academic, Fancy Minimal Pro).
- **Live PDF Previewer**: Real-time side-by-side LaTeX editor and iframe vector PDF renderer with 1-click export.
- **Cover Letter Studio**: AI generator with tone, length, and job description match sliders.

### 📊 Enterprise RAG & Knowledge Base
- **Multi-Format Document Indexer**: Index PDF, DOCX, MD, HTML, CSV, JSON, and TXT files.
- **Semantic Search Engine**: Vector chunk visualizer, in-browser similarity search, and agent attachment capabilities.

### 💼 Career Hub CRM & Job Tracker Pipeline
- **Visual Kanban Board**: Drag-and-drop pipeline (Wishlist, Applied, Interviewing, Offer, Rejected) with salary badges and interview date tags.
- **Mock Interview Simulator**: AI Technical & Behavioral interviewer with STAR framework evaluation feedback.
- **Contacts & Salary Tracker**: Professional CRM for recruiters, hiring managers, and offer comparison metrics.

### 📈 Analytics & Professional Visualizations
- **Custom SVG Data Visualizations**: Weekly token consumption area charts, AI model distribution donut charts, and application conversion funnels.
- **Usage Metrics**: Token velocity tracking, estimated cost savings counters, and average ATS score benchmarks.

### 🎨 12 Theme Engine & Accessibility (WCAG AA)
- **12 Built-in Themes**: Kairos Dark, Kairos Light, Midnight Deep, OLED Pure Black, Nordic Frost, Dracula Gothic, Catppuccin Mocha, Tokyo Night, GitHub Dark, Cyberpunk 2077, Solarized Dark, and High Contrast.
- **WCAG AA Compliant**: High-contrast focus rings (`:focus-visible`), ARIA landmarks (`role`, `aria-label`), keyboard navigation (`Tab`, `Shift+Tab`, `Enter`, `Space`, `Esc`), and desktop command palette (`⌘K`).

---

## 🛠️ Technology Stack

- **Core Application**: Electron 28.0, HTML5, JavaScript (ES6+), Vanilla CSS (Custom Design System tokens).
- **Document Processing**: `mammoth.js` (DOCX parsing), `pdfjs-dist` (PDF parsing & rendering).
- **State & Storage**: `electron-store`, LocalStorage, custom event store architecture.
- **Testing & Tooling**: Vitest (88 unit tests), ESLint v10, Prettier v3.

---

## 🚀 Quick Start

### Download Pre-built Application (Windows)

Download the latest Windows release from the [Releases](https://github.com/MOHAMED-EL-HADDIOUI/Kairos-AI/releases) page:

- **Installer (Recommended)**: `Kairos AI Setup 1.0.0.exe` - Full installer with auto-updater support
- **Portable**: `Kairos AI 1.0.0.exe` - Standalone executable, no installation required

### Build from Source

#### Prerequisites
- [Node.js](https://nodejs.org/) (v18.0 or higher)
- [npm](https://www.npmjs.com/) (v9.0 or higher)

#### Installation

```bash
# Clone the repository
git clone https://github.com/MOHAMED-EL-HADDIOUI/Kairos-AI.git

# Navigate into project directory
cd Kairos-AI

# Install dependencies
npm install

# Start the application in development mode
npm run dev
```

### Running Unit Tests & Code Formatting

```bash
# Run unit tests with Vitest
npm test

# Run ESLint check
npm run lint

# Format code with Prettier
npm run format
```

---

## 👨‍💻 Creator & Author

**Mohamed El Haddioui**

- 🌐 **Portfolio**: [mohamedelhaddioui.netlify.app](https://mohamedelhaddioui.netlify.app/)
- 🤗 **Hugging Face**: [@mohamedelhaddioui](https://huggingface.co/mohamedelhaddioui)
- 💼 **LinkedIn**: [Mohamed El Haddioui](https://www.linkedin.com/in/mohamed-el-haddioui-ba8ba8170/)
- 🐙 **GitHub**: [@MOHAMED-EL-HADDIOUI](https://github.com/MOHAMED-EL-HADDIOUI)
- ✉️ **Email**: [mohamedelhaddioui99@gmail.com](mailto:mohamedelhaddioui99@gmail.com)

---

## 📜 License

This project is licensed under the [MIT License](LICENSE).
