# Project Progress & Acceptance Checklist

Status legend:
- `[PLANNED]` Not yet started
- `[IMPLEMENTED]` Built in source code and UI
- `[TESTED]` Verified via automated tests, benchmarks, or live build/browser verification

---

## Phase Roadmap Status

- **Phase 1 — Foundation** (`React`, `TypeScript`, `Vite`, `Tailwind`, `shadcn/ui`, `Git`, `GitHub Actions`, layout, PWA): `[TESTED]`
- **Phase 2 — Storage & Privacy** (`Dexie/IndexedDB` v1→v2, UUIDs, lock screen, `PBKDF2 + AES-GCM`, safe password change with recovery snapshot, `navigator.storage.persist()`, multi-tab `BroadcastChannel`, emergency dump): `[TESTED]`
- **Phase 3 — Core Editor** (`Tiptap`, `KaTeX`, `CodeBlockLowlight`, tables with paste sanitizer, WebP image compression, PDF attachments, Markdown shortcuts, print CSS, autosave + draft buffer recovery): `[TESTED]`
- **Phase 4 — Knowledge Organization** (Sections/subsections, tags, pinned/recent, `[[links]]`, backlinks, hover previews, auto-update on rename, unlinked mentions, related notes, tabs, outline TOC, saved searches, `MiniSearch`): `[TESTED]`
- **Phase 5 — Data Protection** (Last-10 version history, Recycle Bin with 30-day auto-purge, selective export/import tree, `.knowledgebackup` checksum verification, Markdown/ZIP/JSON/PDF exports, conflict resolution, fresh-workspace restore): `[TESTED]`
- **Phase 6 — Mobile & Offline** (Mobile drawer & touch layout, PWA manifest, Service Worker offline caching, non-destructive update toast): `[TESTED]` (Verified live at 390×844 viewport with SW & manifest generated)
- **Phase 7 — Optional Google Drive** (Manual encrypted `.knowledgebackup` upload/download via GIS + Drive API v3 `drive.file`, public Client ID only): `[IMPLEMENTED]` (Requires user-supplied Google OAuth Client ID to run live against Google Drive; automatic sync `[PLANNED]`)
- **Phase 8 — Academic Templates & Daily Capture** (Built-in academic templates, custom reusable templates, daily notes, quick capture): `[IMPLEMENTED]`
- **Future Postponed Features** (AI chat/summaries, flashcards/SRS, whiteboard, collaboration, plugins, relational DBs, advanced PDF annotation, knowledge graph, split-screen, automatic background sync): `[PLANNED]`

---

## Section 22.7 Acceptance Criteria

- [x] Workspace creation (new local workspace) — `[TESTED]` (`workspace.test.ts`)
- [x] Workspace locking and unlocking — `[TESTED]` (`workspace.test.ts`)
- [x] Incorrect password handling — `[TESTED]` (`workspace.test.ts`)
- [x] Password change with safe re-encryption — `[TESTED]` (`workspace.test.ts` + interrupted recovery check)
- [x] Offline editing and persistence after application restart — `[TESTED]` (`workspace.test.ts`)
- [x] Interrupted autosave recovery — `[TESTED]` (`workspace.test.ts` encrypted `DraftBuffer`)
- [x] Storage quota failure handling and image compression warning — `[TESTED]` (`workspace.test.ts` `checkStorageQuotaStatus`)
- [x] Complete encrypted backup export and restoration (including fresh workspace) — `[TESTED]` (`workspace.test.ts`)
- [x] Selective section, subsection and multi-note export/import — `[TESTED]` (`workspace.test.ts`)
- [x] Corrupted/incompatible backup rejection without damaging existing data — `[TESTED]` (`workspace.test.ts`)
- [x] Concurrent editing detection across multiple browser tabs — `[TESTED]` (`workspace.test.ts` `syncVersion` conflict + `BroadcastChannel` UI)
- [x] Import conflict resolution (keep existing / replace / keep both / diff) — `[TESTED]` (`workspace.test.ts` + `SettingsModal.tsx` diff view)
- [x] Database migration handling — `[TESTED]` (`workspace.test.ts` v1 → v2 upgrade)
- [x] Search performance benchmarked at 1,000, 5,000 and 10,000 notes — `[TESTED]` (`benchmark.test.ts`: 1k=5.05ms, 5k=6.26ms, 10k=8.06ms query)
- [x] Search index cleared from memory when locked — `[TESTED]` (`workspace.test.ts`)
- [x] Mobile layout and PWA installation — `[TESTED]` (Verified 390×844 mobile drawer/editor + PWA manifest & Workbox SW generated)
- [ ] PWA updates applied without data loss — `[IMPLEMENTED]` (`vite-plugin-pwa` prompt mode + non-destructive reload toast)
- [x] Individual Markdown export and complete Markdown ZIP export with hierarchy and attachments — `[TESTED]` (`workspace.test.ts`)
- [x] Attachment and PDF preservation across export/import — `[TESTED]` (`workspace.test.ts`)
- [x] Internal `[[links]]` updating automatically on note rename — `[TESTED]` (`workspace.test.ts` + live `WikiLinkView` stable-ID resolution)
- [x] Production build live and working on GitHub Pages without 404 refresh errors — `[TESTED]` (`https://aziz9022.github.io/personal-knowledge-workspace/` verified HTTP 200 on reload & subpath)
