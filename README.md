# OpenCode Studio (Prompt-Free Action-Driven Desktop GUI)

A modern, zero-terminal desktop GUI application for Linux Mint, wrapping the local **OpenCode CLI** to execute pre-built, professional AI workflows with a single click—**with zero free-text chat/prompt input bars** in the UI.

Configured with **Electron**, **Electron Forge** (with Debian `.deb` and `.zip` makers), and **Vanilla HTML, CSS, and JavaScript**.

---

## Key Features & Architecture

### 1. Dynamic Free Model Discovery & Refresh
- **Zero Hardcoding:** On startup (and via the top-bar **Refresh Models** button), `main.js` dynamically queries:
  - The installed OpenCode CLI via `opencode models --json` / `opencode models`
  - Local configuration files: `~/.config/opencode/opencode.json` & `~/.config/opencode/opencode.jsonc`
  - Local running Ollama instances (`http://127.0.0.1:11434/api/tags`)
  - Built-in free-tier models (`opencode/big-pickle`, `opencode/minimax-m2.5-free`, `opencode/mimo-v2-pro-free`, `opencode/nemotron-3-super-free`, `openrouter/qwen/qwen3-coder:free`, etc.)
- Populates the **Free Model Selector Dropdown** with organized optgroups, provider labels, and badges (`[Free]`, `[CLI]`, `[Local Free]`).

### 2. Pinned Bottom-Left AI Model Limit & Cooldown Timer
- Located in the bottom-left corner of the sidebar.
- **Session Usage Counter:** Displays total requests made during the active session.
- **Rolling Window Countdown (`MM:SS`):** Automatically computes remaining time in the sliding 15-minute rate-limit window.
- **Automatic 429 Cooldown Detection:** When OpenCode CLI emits a `429`, rate limit, or quota error in `stderr`/`stdout`, the widget automatically activates **Cooldown Mode** with an amber/red glowing badge, live countdown timer, and animated progress fill.
- **Persistence Across Restarts:** Timestamps and limit state are saved in `localStorage`, surviving app restarts. Clicking the widget prompts to reset the session counter.

### 3. One-Click Professional Workflow Cards (Zero Textarea Bar)
- **Zero Prompt-Typing:** Replaces open chat boxes with 5 high-impact, pre-engineered workflows:
  1. **Analyze Architecture:** Deep-scans directories, dependencies, and data flow to produce an architectural report.
  2. **Smart AI Run (Architecture-Aware Launch):** AI inspects project files, determines the exact setup & start command, and outputs a strict JSON payload `{ "command": "...", "port": ... }` which the runner automatically launches!
  3. **Code Quality & Bug Audit:** Audits runtime bugs, vulnerabilities, missing error handling, and bottlenecks with file-and-line references.
  4. **Generate / Update README:** Generates a production-grade `README.md` with a one-click **"Save to README.md"** button to commit directly to the project root.
  5. **Explain Entry Points & Flow:** Maps out bootstrapping, main entry modules, and request flow for rapid developer onboarding.

### 4. Live AI Workflow Stream
- Real-time streaming of tokens, tool calls (`[TOOL CALL: read_file]`), thought reasoning, and file changes.
- Live auto-scroll, formatted Markdown rendering, and code syntax highlighting with copy buttons.
- Dedicated **"Stop Agent"** button sending `SIGINT` / `SIGTERM` signals.

### 5. Headless OpenCode & One-Click Project Runner
- **Linux Mint PATH Resolution:** Resolves and prepends `~/.local/bin`, `/usr/local/bin`, `~/.npm-global/bin`, and the active Node directory in `~/.nvm/versions/node/*/bin`.
- **Bottom App Console Drawer:** Streams live server logs with ANSI colors, live localhost port detection (`http://localhost:3000`), **Open in Browser**, **Restart**, and **Stop** controls.

---

## Project Structure

```
ZeroTerm/
├── package.json        # Electron Forge config (.deb & .zip makers)
├── main.js             # IPC handlers, dynamic free-model scanner, Linux PATH & runner
├── preload.js          # Secure contextBridge API with contextIsolation: true
├── index.html          # Semantic action-driven layout (zero textareas)
├── styles.css          # Dark developer theme (8px spatial grid, bottom-left limit widget)
├── renderer.js         # Dynamic model loader, limit timer tracker, live workflow stream
├── assets/
│   ├── icon.png        # 512x512 application icon
│   └── icon.svg        # Vector branding icon
└── README.md           # Documentation
```

---

## Getting Started

### 1. Prerequisites
- **Node.js**: v18+ (tested on Node v20/v22/v24)
- **OpenCode CLI**: Installed locally (`npm install -g opencode-ai` or `curl -fsSL https://opencode.ai/install.sh | bash`)

### 2. Development Mode
```bash
# Run the application
npm start
```

### 3. Build Debian (.deb) Package for Linux Mint
```bash
# Build the .deb installer
npm run make
```

The resulting package will be generated inside `out/make/deb/x64/opencode-studio_1.0.0_amd64.deb` and can be installed via:
```bash
sudo dpkg -i out/make/deb/x64/opencode-studio_1.0.0_amd64.deb
```
