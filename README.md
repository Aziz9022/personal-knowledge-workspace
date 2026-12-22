# Personal Knowledge Workspace

An offline-first, client-side encrypted personal knowledge management web application designed for long-term academic study and note-taking. Built with React, TypeScript, Vite, Tailwind CSS, Tiptap, KaTeX, Dexie.js (IndexedDB), Web Crypto API, and MiniSearch, and deployable directly to GitHub Pages without any paid backend, database, or recurring API cost.

---

## Key Features

- **Client-Side Encryption & Lock Screen**:
  - Zero plaintext note titles, note bodies, section/subsection names, attachments, revisions, or deleted items in IndexedDB.
  - Encryption keys are derived locally from your password using **PBKDF2-SHA256 (310,000 iterations)** and a random 128-bit salt, then used with **AES-GCM (256-bit)** and unique 96-bit IVs per record.
  - Derived keys and the decrypted MiniSearch index reside in memory only and are wiped immediately on manual lock (`Ctrl+L`) or automatic inactivity lock.
  - Locked screen displays only a generic icon, title, password input, and unlock button.
  - Transactional password change with a temporary recovery snapshot in IndexedDB so an interrupted re-encryption can recover cleanly.
- **Hierarchical Organization & Interconnected Knowledge**:
  - Customizable **Sections → Subsections → Notes** with stable UUIDs, custom icons/colors, reordering, and Recycle Bin with configurable auto-purge (default 30 days).
  - **Internal `[[Note Title]]` Links** with live autocomplete picker, stable-ID resolution (links survive note renames), hover previews, **Backlinks**, **Unlinked Mentions** detector, and **Related Notes**.
  - Multiple open note tabs, toggleable **Outline (TOC)** panel, **Pinned** & **Recently Viewed** lists, **Quick Note Capture (`Ctrl+N`)**, **Daily Notes**, and **Saved Searches**.
- **Academic Rich-Text Editor (Tiptap + KaTeX)**:
  - Markdown shortcuts (`#`, `##`, `**bold**`, `*italic*`, `` `code` ``, `-`, `1.`, `>`), checklists, blockquotes, callouts, collapsible toggle blocks, and horizontal rules.
  - **Mathematics (KaTeX)** inline (`$...$`) and block (`$$...$$`) equations with an interactive LaTeX editor and snippet buttons.
  - **Syntax-highlighted code blocks** (Python, SQL, JavaScript, TypeScript, JSON, Bash, CSS, HTML/XML) with one-click copy.
  - **Tables** with external-style stripping on paste, row/column editing, and mobile horizontal scrolling.
  - **Images & PDFs**: Client-side WebP compression (max width 1200px) with storage quota warnings, plus PDF attachments.
  - **Academic & Custom Templates**: Math concept, programming snippet, German vocabulary/grammar, research paper summary, university lecture notes, and user-saved custom templates.
- **Reliability & Concurrency**:
  - Debounced autosave with immediate encrypted local draft buffering for interrupted-save recovery.
  - Cross-tab edit detection via `BroadcastChannel` and `syncVersion` checks with Reload / Keep Local Edits conflict prompts.
  - Persistent storage requests (`navigator.storage.persist()`), configurable backup reminders, last-10 revision history per note, and one-click **Emergency Raw Encrypted Dump**.
- **Data Portability & Backups**:
  - **`.knowledgebackup`**: Versioned, password-encrypted, SHA-256 verified portable backup archive.
  - **Selective Export & Import**: Expandable Section → Subsection → Note tree with search, counts, preview, automatic hierarchy creation, and interactive conflict resolution (`Keep existing`, `Replace`, `Keep both`, diff preview).
  - **Open Formats**: Individual `.md`, folder-preserving **Markdown ZIP** (with `assets/` and relative links), structured **JSON**, and print-ready **PDF** (`@media print`).
- **Offline PWA & Mobile Support**:
  - Responsive mobile drawer layout, touch-friendly controls, Web App Manifest, Service Worker offline caching, and non-destructive update toast (`New version available — Reload`).
- **Optional Manual Google Drive Backup (Phase 7)**:
  - Uses Google Identity Services + Drive REST API v3 (`drive.file` scope) to upload/download locally encrypted `.knowledgebackup` files using your own public Google OAuth Client ID.

---

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite
- **Styling & UI**: Tailwind CSS, Radix UI primitives (shadcn/ui pattern), Lucide Icons
- **Local Database**: IndexedDB via Dexie.js (versioned schema & migrations)
- **Encryption**: Web Crypto API (`PBKDF2` + `AES-GCM`)
- **Search**: MiniSearch (chunked non-blocking in-memory indexing)
- **Editor & Math**: Tiptap, lowlight, KaTeX
- **Portability & PWA**: JSZip, `@media print` CSS, `vite-plugin-pwa` (Workbox)

---

## Local Development

```bash
npm install
npm run dev
```

Run tests and search benchmarks (1,000 / 5,000 / 10,000 notes):

```bash
npm test
npm run benchmark
```

Build production bundle:

```bash
npm run build
```

---

## GitHub Pages Deployment & Public Repo Privacy

1. This repository contains **only generic application source code and non-personal demonstration content**. Personal notes, passwords, backups, and OAuth secrets are never stored in Git.
2. Note on publicly visible GitHub metadata: Because GitHub Pages hosts static sites from a GitHub repository, the repository owner's GitHub username (`Aziz9022`) and repository name (`personal-knowledge-workspace`) appear in the public URL (`https://aziz9022.github.io/personal-knowledge-workspace/`). No personal notes or workspace data are ever transmitted to GitHub.
3. `.github/workflows/deploy.yml` builds the app on pushes to `main` with `VITE_BASE_PATH=/personal-knowledge-workspace/` and deploys via `actions/deploy-pages@v4`.
4. `public/404.html` and `index.html` preserve SPA state so refreshing the app on any subpath does not produce a 404 error.

---

## Usage Guide

1. **First Launch**: Create a local workspace password (minimum 6 characters), or switch to **Restore Backup** to initialize directly from an existing `.knowledgebackup` file.
2. **Organize**: Create sections and subsections in the left sidebar; customize icons/colors or reorder them.
3. **Write & Link**: Type `#` for headings, `$...$` or `$$` for KaTeX math, or `[[` to search and link to other notes.
4. **Search**: Press `Ctrl+K` (`Cmd+K` on macOS) to search across titles, contents, sections, subsections, and tags, or save recurring queries to the sidebar.
5. **Back Up & Transfer Between Devices**:
   - Open **Settings → Data Management → Export Data**.
   - Select all or specific notes in the tree, enter an encryption password, and export a `.knowledgebackup` file.
   - Transfer the `.knowledgebackup` file via USB, email, messaging, or optional Google Drive upload.
   - On another device, open **Settings → Data Management → Import Data** (or **Restore Backup** on a fresh workspace), verify the checksum, and resolve any conflicts.

### Optional Google Drive Setup (Public Client ID Only)

1. Create a project in Google Cloud Console and enable the **Google Drive API**.
2. Configure an OAuth Consent Screen and create an **OAuth 2.0 Client ID (Web application)**.
3. Add your GitHub Pages origin (e.g., `https://aziz9022.github.io`) and `http://localhost:5173` to **Authorized JavaScript origins**.
4. Paste only the **Client ID** into **Settings → Data Management → Google Drive (Optional)** inside the app. Never place any client secret in this repository.

---

## Markdown Conversion Caveats

- Standard Markdown exports preserve headings, paragraphs, bold, italic, strikethrough, inline code, fenced code blocks with language tags, blockquotes, lists, checklists, tables, links, images, and LaTeX (`$...$` / `$$...$$`).
- Rich-text features without a universal plain-Markdown equivalent degrade gracefully:
  - **Callouts** export as GitHub-style alert blockquotes (`> [!NOTE]`, `> [!TIP]`, `> [!WARNING]`).
  - **Collapsible Toggle Blocks** export as HTML `<details><summary>...</summary>...</details>`.
  - **Highlights** export as `==text==` and **Underlines** as `<u>text</u>`.
  - **Custom text colors** are omitted in plain Markdown.

---

## Storage & Security Limitations

- **Browser Storage Is Not a Solo Permanent Copy**: Clearing browser site data, uninstalling the browser, or aggressive OS storage eviction (especially on iOS Safari) can remove IndexedDB data. Although the app calls `navigator.storage.persist()` on unlock, always maintain external `.knowledgebackup` exports.
- **No Password Recovery**: Because no server or escrow key exists, a forgotten workspace password cannot be recovered.
- **Client-Side Threat Model**: While locked, sensitive data in IndexedDB is encrypted with AES-GCM. While unlocked, derived keys and decrypted notes exist in browser memory—anyone with local physical access to an unlocked browser session or malicious browser extensions could inspect memory.
- **Security Review Notice**: This cryptography implementation uses standard Web Crypto primitives, but an independent security audit is recommended before relying on it for formal high-assurance security guarantees.

---

## Troubleshooting

- **App stuck on an old version after deploy**: Click **Reload** on the bottom-right update toast, or refresh once after the new Service Worker activates.
- **Forgot password**: Unlocking is impossible without the password; restore from your latest `.knowledgebackup` into a fresh workspace (clear site data or use another browser profile).
- **Storage quota exceeded**: Delete unused large attachments, empty the Recycle Bin, and export a `.knowledgebackup` first.

---

## Postponed Future Roadmap

- AI chat/summarization, flashcard generation & spaced repetition, infinite whiteboard, real-time collaborative editing, plugin marketplace, relational databases, advanced PDF annotation, split-screen editing/transclusion, local interactive knowledge graph, and automatic background cloud sync.
