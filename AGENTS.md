# AGENTS.md — ClipBatch Engineering Rulebook & Live Phase Tracker

> **CRITICAL FOR ALL AI AGENTS:** Read this file and `INSTRUCTION.md` at the beginning of every session before making any edits. Always update the **Live Phase Checklist & Changelog** below after completing each phase or significant change.

---

## 1. Project Identity & Core Goal
**ClipBatch** is a production-ready TypeScript monorepo application that converts a single YouTube URL into **10 to 15 vertical (`1080x1920`) YouTube Shorts** with synced Hormozi-style word-highlighted `.ass` captions, viral moment selection via Gemini (`gemini-2.5-flash`), word-level transcription via Groq Whisper (`whisper-large-v3-turbo`), local organized folder exports (`.mp4` + `.txt` metadata + `manifest.json`), and a dark creator-studio web UI.

---

## 2. Non-Negotiable Technical Stack
- **Monorepo:** `npm` workspaces (`packages/shared`, `apps/api`, `apps/web`)
- **Runtime:** Node.js v22+ (`tsx` for dev, strict TypeScript across all packages)
- **Backend (`apps/api`):**
  - Fastify (`fastify`, `@fastify/cors`, `@fastify/static`, `fastify-type-provider-zod`, `zod`)
  - Prisma ORM (`prisma`, `@prisma/client`) + PostgreSQL (`DATABASE_URL`)
  - `pg-boss` for PostgreSQL-backed background job queues (`ingest-video`, `analyze-moments`, `render-clip`) — **NEVER use Redis or BullMQ**
- **AI & Media:**
  - `@google/genai` (`gemini-2.5-flash` with structured JSON schema + `GeminiKeyRotator` round-robin key rotation)
  - `groq-sdk` (`whisper-large-v3-turbo` with `verbose_json` and `["word", "segment"]` timestamp granularities)
  - `archiver` for streaming `.zip` downloads of finished batches
  - External binaries (`yt-dlp`, `ffmpeg`, `ffprobe`) invoked exclusively via `child_process.spawn` with array arguments (never shell string interpolation)
- **Frontend (`apps/web`):**
  - React 19 + TypeScript + Vite + Tailwind CSS
  - `@tanstack/react-router`, `@tanstack/react-query`, `@tanstack/react-table`
  - `lucide-react`, `sonner`, `zod`

---

## 3. Critical Engineering & Cross-Platform Rules

1. **PowerShell & Windows Environment Notes:**
   - On Windows PowerShell where execution policy blocks `npm.ps1`, invoke `npm.cmd` or `npx.cmd`.
2. **Windows FFmpeg Filter Path Escaping (`apps/api/src/utils/paths.ts`):**
   - When passing a subtitle file path into FFmpeg's `-vf "ass='...'"` or `-filter_complex "...ass='...'..."` on Windows, backslashes `\` break filter parsing and drive colons (`C:`) act as option delimiters.
   - Always normalize filter paths: replace `\` with `/`, escape `:` as `\:` (e.g., `C\:/Users/.../clip.ass`), escape single quotes, and wrap the path in single quotes `ass='...'`.
3. **HTML5 Video Seeking (HTTP 206 Partial Content):**
   - `@fastify/static` must serve `/media/exports/` and `/media/thumbs/` with `acceptRanges: true` so `<video>` tags seek smoothly.
4. **Long Video Audio Chunking (Groq 25 MB Limit):**
   - Extract `16000Hz` mono `48kbps` MP3.
   - If file size > `20 MB`, split into 900s (15-min) chunks (`-f segment -segment_time 900 -c copy`).
   - Measure each chunk's exact duration with `ffprobe` and accumulate `offsetSec` so word/segment timestamps never drift on multi-hour videos.
5. **Gemini Multi-Key Rotation & Post-Processing:**
   - Support comma-separated `GEMINI_API_KEYS` with automatic retry on `429` / quota errors across keys.
   - Clamp `[startSec, endSec]` within `[0, durationSec]`, enforce minimum clip length (`>= 15s`), remove overlaps (`> 3s`), sort by `viralityScore` descending, and assign `rank` `1..N`.
6. **FFmpeg 9:16 Rendering & `.ass` Captions:**
   - Output: `1080x1920`, `30fps`, `libx264` (`-crf 20 -preset fast -pix_fmt yuv420p`), `aac 192k`, `-movflags +faststart`, audio normalized with `loudnorm`.
   - Fast input seek: place `-ss <startSec>` BEFORE `-i <sourceFile>` and `-t <durationSec>` after.
   - Support all 3 `FramingMode`s: `CENTER_CROP`, `BLUR_FIT`, `SPLIT_SCREEN`.
   - Use `.ass` events for both Hormozi-style word-highlighted captions (`Alignment=2, MarginV=380`) and optional 0.0s–3.5s top hook banner (`Alignment=8, MarginV=160`) to avoid missing `drawtext` fontconfig issues on Windows.
7. **Path Traversal Guard on Local Folder Operations:**
   - Every export or `open-folder` operation must validate that `path.resolve(targetPath)` starts with `path.resolve(exportBaseDir)`.

---

## 4. Live Phase Checklist & Changelog

- [x] **Phase 1 — Rulebooks & Monorepo Scaffold**
  - Create `AGENTS.md`, `INSTRUCTION.md`, `.env.example`, `.gitignore`, root `package.json`.
  - Scaffold `packages/shared`, `apps/api`, `apps/web`.
  - Create `apps/api/prisma/schema.prisma` and `apps/api/prisma/seed.ts`.
  - Verify dependencies install, Prisma client generates, and `npm run typecheck` passes.
- [x] **Phase 2 — Core API, Health Check & Queue Infrastructure**
  - Implement `env.ts` (`GeminiKeyRotator`), `prisma.ts`, `utils/process.ts`, `utils/paths.ts`, `utils/time.ts`, `queue/boss.ts`, and all Fastify routes (`health`, `settings`, `presets`, `videos`, `clips`).
  - Verify Fastify server boots and `/api/health` responds.
- [x] **Phase 3 — Download, Chunked Transcription & Viral Moment AI**
  - Implement `ytdlp.service.ts`, `audio.service.ts`, `transcribe.service.ts`, `gemini.service.ts`.
  - Verify timestamp offset merging, overlap filtering, and ASS time formatting via test script.
- [x] **Phase 4 — FFmpeg 9:16 Renderer, `.ass` Captions & Local Folder Exporter**
  - Implement `subtitle.service.ts`, `ffmpeg.service.ts`, `export.service.ts`, and `queue/workers.ts`.
  - Verify `1080x1920` MP4 rendering across framing modes with burned-in `.ass` subtitles.
- [x] **Phase 5 — React + TanStack Studio UI**
  - Implement `RootLayout`, `DashboardPage`, `VideoGalleryPage`, `PresetsPage`, `SettingsPage`, and all components (`UrlSubmitForm`, `VideosTable`, `ShortCard`, `ClipEditDrawer`, `StatusBadge`).
  - Verify `npm run build` succeeds cleanly.
- [x] **Phase 6 — End-to-End Smoke Test & Documentation**
  - Verify DB setup/migrations/seed, test API + UI integration, write `README.md`, and record final handoff notes.

### Changelog
- **2026-11-30 (Phase 1 Started):** Created `AGENTS.md` and `INSTRUCTION.md` as foundational rulebooks.
- **2026-11-30 (Phase 1 Completed):** Scaffolded `packages/shared`, `apps/api`, and `apps/web`, created Prisma schema & seed, installed 405 workspace packages, generated Prisma Client v6.19.3, and verified `npm.cmd run typecheck` passes across all workspaces.
- **2026-11-30 (Phase 2 Completed):** Implemented `env.ts` (`GeminiKeyRotator`), `prisma.ts`, `utils/process.ts`, `utils/paths.ts`, `utils/time.ts`, `queue/boss.ts`, and all Fastify REST routes (`health`, `settings`, `presets`, `videos`, `clips`). Verified Fastify server boot and `GET /api/health` response.
- **2026-11-30 (Phase 3 Completed):** Implemented `ytdlp.service.ts`, `audio.service.ts`, `transcribe.service.ts`, and `gemini.service.ts`. Verified multi-chunk timestamp offset merging, clip overlap removal, bounds clamping, and ASS time formatting via unit test suite.
- **2026-11-30 (Phase 4 Completed):** Implemented `subtitle.service.ts` (Hormozi word-highlighted `.ass` + 3.5s Hook Banner), `ffmpeg.service.ts` (`CENTER_CROP`, `BLUR_FIT`, `SPLIT_SCREEN` 1080x1920 30fps filtergraphs + poster thumbnail), `export.service.ts` (organized local export folder, `.mp4` + `.txt` + `manifest.json`, path traversal guard), and `queue/workers.ts` (`pg-boss` workers). Verified via `PHASE_4_VERIFICATION_PASSED`.
- **2026-11-30 (Phase 5 Completed):** Implemented React 19 + TanStack Router / Query / Table creator studio UI across `RootLayout`, `DashboardPage`, `VideoGalleryPage`, `PresetsPage`, `SettingsPage`, and all components (`UrlSubmitForm`, `VideosTable`, `ShortCard`, `ClipEditDrawer`, `StatusBadge`). Verified `npm.cmd run build` passes with zero errors.
- **2026-11-30 (Phase 6 Completed):** Verified end-to-end API + UI build, HTTP 206 static range routes, unit/integration verification suite, updated `INSTRUCTION.md` and `AGENTS.md`, and wrote comprehensive `README.md`.
- **2026-11-30 (Performance & Real-Time UX Boost):** Optimized FFmpeg encoding from 3+ min/clip to ~23s/clip (10 clips render in 3–4 min) via `libx264 -preset ultrafast -crf 22 -tune fastdecode -threads 0`, prioritized `vcodec^=avc1` (H.264) in `yt-dlp` to avoid CPU-bottlenecked AV1 decoding, converted `loudnorm` to `linear=true` for 3x audio speedup, fixed React Query flashing by stabilizing `queryKey` and adding `placeholderData: (prev) => prev`, and implemented zero-refresh real-time animated batch progress tracker on both Dashboard and Shorts pages.
- **2026-11-30 (Project Categories & Date Filtering):** Added Project Categories (Select2 searchable dropdown + quick-click project pills with clip counts) and Date Range Filtering (All Time, Today, Yesterday, Past 7 Days, Older) with sorting by Newest / Oldest across both `AllShortsPage` and `VideosTable`.
- **2026-11-30 (Empty State "No Data Found"):** Implemented dedicated "No Data Found (Koi Data Nahi Mila)" cards with clear descriptions and one-click "Reset Filters" buttons across all filter combinations in `AllShortsPage`, `VideosTable`, and `VideoGalleryPage`.
- **2026-11-30 (UI Cleanup, Roman Urdu Removal, Header Today's Limit & Dark Mode Polish):** Removed all Roman Urdu labels across `AllShortsPage`, `VideosTable`, and `VideoGalleryPage` replacing them with clean English; decluttered Header by removing duplicated navigation pills (left vertical rail remains primary) and adding an animated live "Today's Limit" quota tracker (`Today's Limit: X / 50 Clips`); revamped Dark Mode across `apps/web/src/index.css` with high-contrast surfaces (`#0b0c0e`, `#14151a`, `#1a1b22`, `#262835`), refined input/textarea controls, vivid tag badges, and custom dark shadows.
