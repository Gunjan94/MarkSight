# MarkSight — See Markdown Clearly

A Chrome extension that renders `.md` files with beautiful formatting, live editing, and export — right in your browser.

## Features

- **Beautiful rendering** — GitHub-style headings, tables, code blocks, lists
- **Table of Contents** — auto-generated sidebar with scroll tracking
- **Syntax highlighting** — 190+ programming languages
- **Live editor** — split-pane with instant preview
- **Export** — PDF, Word (.doc), HTML with one click
- **Dark mode** — toggle with saved preference
- **Search** — in-page with match highlighting
- **Keyboard shortcuts** — Ctrl+E (edit), Ctrl+S (save), Ctrl+F (search), Ctrl+P (export)

## Install

### Chrome Extension (from source)

1. Clone this repo or download ZIP
2. Go to `chrome://extensions`
3. Enable **Developer mode**
4. Click **Load unpacked** → select this folder
5. Click Details → enable **"Allow access to file URLs"**
6. Open any `.md` file in Chrome

### TamperMonkey (alternative)

Install via one-click: [Axzile Install Link](https://axzile.corp.amazon.com/-/carthamus/download_script/mark-sight-%E2%80%94-markdown-viewer.user.js)

## Usage

- Open any local `.md` file in Chrome — renders automatically
- Click extension icon → **"Open Demo Document"** to preview features
- Use toolbar buttons or keyboard shortcuts for all actions

## Privacy

- No data collection
- No network requests
- Works completely offline
- All processing happens locally

## Tech Stack

- [marked.js](https://github.com/markedjs/marked) — Markdown parser
- [DOMPurify](https://github.com/cure53/DOMPurify) — HTML sanitization
- [highlight.js](https://highlightjs.org/) — Syntax highlighting
- [html2pdf.js](https://github.com/eKoopmans/html2pdf.js) — PDF export

## License

MIT
