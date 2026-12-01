# INSTRUCTION.md — ClipBatch Master Architectural Specification & Handoff Guide

> **PURPOSE:** This document is the single source of truth for the **ClipBatch** architecture, database schema, API contracts, media pipeline specifications, UI design, and current project status so any subsequent prompt or agent session can resume seamlessly without drift.

---

## 1. Core Product Goal
The user pastes a single YouTube URL into the web UI. The backend:
1. Downloads the video (`yt-dlp` best 1080p MP4).
2. Extracts `16kHz` mono MP3 audio and chunks into 15-minute segments if `> 20 MB`.
3. Transcribes with word-level & segment-level timestamps via Groq Whisper (`whisper-large-v3-turbo`), merging chunk timestamps using exact `ffprobe` durations.
4. Sends the timestamped transcript to Gemini (`gemini-2.5-flash`) with multi-key round-robin failover (`GeminiKeyRotator`) to identify the top **10 to 15 non-overlapping viral moments** (`25s–58s` default).
5. Renders all 10 to 15 vertical (`1080x1920`) YouTube Shorts via `ffmpeg` with:
   - `CENTER_CROP`, `BLUR_FIT`, or `SPLIT_SCREEN` framing
   - Burned-in Hormozi-style word-highlighted `.ass` captions
   - Optional 3.5-second top Hook Banner via `.ass`
   - Extracted `.jpg` poster thumbnail
6. Saves every finished `.mp4`, copy-paste `.txt` upload metadata file, and `manifest.json` into an organized local export folder (`exports/<YYYY-MM-DD>_<video-slug>_<videoIdShort>/`).
7. Displays all Shorts in a clean dark creator-studio UI gallery with exclusive 9:16 video preview, 1-click copy for Titles/Descriptions/Hashtags, slide-over Trim/Caption/Framing Editor with Re-render, ZIP batch download, Open Local Folder button, and Mark Uploaded tracker.

---

## 2. Locked Tech Stack
- **Monorepo:** `npm` workspaces (`packages/shared`, `apps/api`, `apps/web`)
- **Runtime:** Node.js v22+ (TypeScript strict mode)
- **Frontend (`apps/web`):**
  - React 19 + TypeScript + Vite + Tailwind CSS
  - `@tanstack/react-router` (type-safe routing)
  - `@tanstack/react-query` (data fetching + 3s live polling while jobs are active)
  - `@tanstack/react-table` (sortable/filterable source videos table)
  - `lucide-react`, `sonner`, `zod`
- **Backend (`apps/api`):**
  - Fastify (`fastify`, `@fastify/cors`, `@fastify/static`, `fastify-type-provider-zod`, `zod`)
  - Prisma ORM (`prisma`, `@prisma/client`) + PostgreSQL
  - `pg-boss` (PostgreSQL-backed job queue — no Redis/BullMQ)
- **AI & Media Processing:**
  - `@google/genai` (`gemini-2.5-flash` structured JSON output + multi-key rotation)
  - `groq-sdk` (`whisper-large-v3-turbo` word-level timestamps)
  - `archiver` (ZIP stream export)
  - System binaries: `yt-dlp`, `ffmpeg`, `ffprobe` via `child_process.spawn`

---

## 3. Target Monorepo Directory Structure

```text
clip-batch/
├── AGENTS.md
├── INSTRUCTION.md
├── README.md
├── package.json
├── .env.example
├── .gitignore
├── packages/
│   └── shared/
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── index.ts
│           ├── enums.ts
│           └── schemas.ts
├── apps/
│   ├── api/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   └── seed.ts
│   │   ├── storage/              # gitignored temp files (sources/, audio/, captions/, thumbs/)
│   │   ├── exports/              # gitignored final output folders
│   │   └── src/
│   │       ├── server.ts
│   │       ├── config/
│   │       │   └── env.ts
│   │       ├── db/
│   │       │   └── prisma.ts
│   │       ├── utils/
│   │       │   ├── process.ts
│   │       │   ├── paths.ts
│   │       │   └── time.ts
│   │       ├── queue/
│   │       │   ├── boss.ts
│   │       │   └── workers.ts
│   │       ├── services/
│   │       │   ├── ytdlp.service.ts
│   │       │   ├── audio.service.ts
│   │       │   ├── transcribe.service.ts
│   │       │   ├── gemini.service.ts
│   │       │   ├── subtitle.service.ts
│   │       │   ├── ffmpeg.service.ts
│   │       │   └── export.service.ts
│   │       └── routes/
│   │           ├── health.routes.ts
│   │           ├── videos.routes.ts
│   │           ├── clips.routes.ts
│   │           ├── presets.routes.ts
│   │           └── settings.routes.ts
│   └── web/
│       ├── package.json
│       ├── tsconfig.json
│       ├── vite.config.ts
│       ├── index.html
│       └── src/
│           ├── main.tsx
│           ├── index.css
│           ├── lib/
│           │   ├── api.ts
│           │   └── queryClient.ts
│           ├── router.tsx
│           ├── routes/
│           │   ├── RootLayout.tsx
│           │   ├── DashboardPage.tsx
│           │   ├── VideoGalleryPage.tsx
│           │   ├── PresetsPage.tsx
│           │   └── SettingsPage.tsx
│           └── components/
│               ├── UrlSubmitForm.tsx
│               ├── VideosTable.tsx
│               ├── ShortCard.tsx
│               ├── ClipEditDrawer.tsx
│               └── StatusBadge.tsx
```

---

## 4. Exact Prisma Schema (`apps/api/prisma/schema.prisma`)

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum FramingMode {
  CENTER_CROP
  SPLIT_SCREEN
  BLUR_FIT
}

enum VideoStatus {
  QUEUED
  DOWNLOADING
  TRANSCRIBING
  ANALYZING
  RENDERING
  COMPLETED
  PARTIAL
  FAILED
}

enum ClipStatus {
  PENDING
  RENDERING
  READY
  UPLOADED
  FAILED
}

model LayoutPreset {
  id              String        @id @default(cuid())
  name            String        @unique
  framingMode     FramingMode   @default(CENTER_CROP)
  cropConfigJson  Json?         // For SPLIT_SCREEN: { cam: {x,y,w,h}, main: {x,y,w,h} } normalized 0..1
  captionColor    String        @default("&H0000FFFF") // ASS BGR yellow
  captionFontSize Int           @default(72)
  captionMarginV  Int           @default(380)
  showHookBanner  Boolean       @default(true)
  isDefault       Boolean       @default(false)
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt
  videos          SourceVideo[]
}

model SourceVideo {
  id             String        @id @default(cuid())
  youtubeUrl     String
  youtubeId      String
  title          String?
  channelName    String?
  durationSec    Float?
  thumbnailUrl   String?
  requestedCount Int           @default(12) // Validated 10..15
  minClipSec     Int           @default(25)
  maxClipSec     Int           @default(58)
  layoutPresetId String?
  layoutPreset   LayoutPreset? @relation(fields: [layoutPresetId], references: [id], onDelete: SetNull)
  status         VideoStatus   @default(QUEUED)
  progress       Int           @default(0)
  errorMessage   String?
  sourceFilePath String?
  exportDirPath  String?
  transcriptJson Json?         // { words: [{word,start,end}], segments: [{text,start,end}] }
  clips          ShortClip[]
  createdAt      DateTime      @default(now())
  updatedAt      DateTime      @updatedAt

  @@index([status])
  @@index([createdAt])
}

model ShortClip {
  id               String      @id @default(cuid())
  sourceVideoId    String
  sourceVideo      SourceVideo @relation(fields: [sourceVideoId], references: [id], onDelete: Cascade)
  rank             Int
  viralityScore    Int         @default(80)
  reason           String?
  startSec         Float
  endSec           Float
  durationSec      Float
  framingMode      FramingMode @default(CENTER_CROP)
  hookHeadline     String?
  ytTitle          String
  ytDescription    String
  ytHashtags       String[]
  captionWordsJson Json?       // Editable array of { word: string, start: number, end: number } relative to clip 0.0s
  status           ClipStatus  @default(PENDING)
  errorMessage     String?
  outputFilePath   String?     // Relative to EXPORT_DIR for safe serving & portability
  metadataFilePath String?
  thumbnailPath    String?     // Relative to WORK_DIR/thumbs
  uploadedAt       DateTime?
  createdAt        DateTime    @default(now())
  updatedAt        DateTime    @updatedAt

  @@index([sourceVideoId, rank])
  @@index([status])
}

model AppSetting {
  id                String  @id @default("default")
  exportBaseDir     String  @default("./exports")
  defaultShortCount Int     @default(12)
  defaultMinSec     Int     @default(25)
  defaultMaxSec     Int     @default(58)
  ffmpegConcurrency Int     @default(2)
  keepSourceVideo   Boolean @default(true)
}
```

---

## 5. REST API Contract

- `GET /api/health` -> `{ ok, db, binaries: { ffmpeg, ffprobe, ytdlp }, keys: { geminiCount, groqConfigured }, exportDirWritable }`
- `GET /api/videos` -> List `SourceVideo`s newest-first with aggregated `{ totalClips, readyClips, uploadedClips, failedClips }`.
- `POST /api/videos` -> Body: `{ youtubeUrl, requestedCount (10..15), minClipSec (15..45), maxClipSec (30..60), layoutPresetId? }`. Validates YouTube URL, creates `SourceVideo`, enqueues `ingest-video`, returns `201`.
- `GET /api/videos/:id` -> Full `SourceVideo` + ordered `clips` (including computed `videoUrl` `/media/exports/...` and `thumbnailUrl` `/media/thumbs/...`).
- `DELETE /api/videos/:id` -> Deletes DB record and optionally deletes local export/source files (`?deleteFiles=true`).
- `POST /api/videos/:id/open-folder` -> Opens local export folder in OS file explorer.
- `GET /api/videos/:id/download-zip` -> Streams a `.zip` archive of all `READY`/`UPLOADED` MP4s + `.txt` files.
- `PATCH /api/clips/:clipId` -> Update `startSec`, `endSec`, `framingMode`, `hookHeadline`, `ytTitle`, `ytDescription`, `ytHashtags`, or `captionWordsJson`.
- `POST /api/clips/:clipId/rerender` -> Sets clip `status = PENDING`, enqueues `render-clip`.
- `POST /api/clips/:clipId/toggle-uploaded` -> Toggles `READY` <-> `UPLOADED` and sets/clears `uploadedAt`.
- `DELETE /api/clips/:clipId` -> Deletes clip record and its `.mp4`/`.txt`/`.jpg` files.
- `GET /api/presets`, `POST /api/presets`, `PATCH /api/presets/:id`, `DELETE /api/presets/:id`.
- `GET /api/settings`, `PATCH /api/settings`.

---

## 6. Session Continuation Status (Where We Left Off)
- **Current Phase:** ALL PHASES COMPLETED (Phases 1 through 6)
- **Completed:**
  - **Phase 1:** `AGENTS.md`, `INSTRUCTION.md`, `.env.example`, `.gitignore`, root `package.json`, `packages/shared`, `apps/api` (`prisma/schema.prisma`, `prisma/seed.ts`), and `apps/web` scaffolded; dependencies installed and Prisma Client v6.19.3 generated.
  - **Phase 2:** Core API (`server.ts`, `config/env.ts` with `GeminiKeyRotator`, `db/prisma.ts`, `utils/process.ts`, `utils/paths.ts`, `utils/time.ts`, `queue/boss.ts`, and all Fastify REST routes `health`, `settings`, `presets`, `videos`, `clips`) implemented and verified.
  - **Phase 3:** `ytdlp.service.ts`, `audio.service.ts` (16kHz mono MP3 + 900s chunking if >20 MB), `transcribe.service.ts` (Groq Whisper `whisper-large-v3-turbo` + exact `ffprobe` cumulative offset merge), and `gemini.service.ts` (`gemini-2.5-flash` structured JSON + bounds/overlap post-processor) implemented and verified.
  - **Phase 4:** `subtitle.service.ts` (Hormozi active-word highlighted `.ass` + 3.5s top Hook Banner), `ffmpeg.service.ts` (`CENTER_CROP`, `BLUR_FIT`, `SPLIT_SCREEN` 1080x1920 30fps filtergraphs with Windows-safe filter path escaping + poster thumbnail extraction), `export.service.ts` (`01_<slug>.mp4`, `01_<slug>.txt`, `manifest.json`, path traversal guard), and `queue/workers.ts` (`pg-boss` workers) implemented and verified.
  - **Phase 5:** React 19 + Vite + Tailwind + TanStack (`@tanstack/react-router`, `@tanstack/react-query`, `@tanstack/react-table`) Studio UI implemented (`RootLayout`, `DashboardPage`, `VideoGalleryPage`, `PresetsPage`, `SettingsPage`, `UrlSubmitForm`, `VideosTable`, `ShortCard`, `ClipEditDrawer`, `StatusBadge`). Production bundle verified via `npm.cmd run build`.
  - **Phase 6:** Comprehensive `README.md` written and final smoke test verification completed.
- **How to Resume / Run Locally:**
  1. Configure `DATABASE_URL`, `GEMINI_API_KEYS`, and `GROQ_API_KEY` in `.env` (and copy to `apps/api/.env` if running Prisma CLI directly).
  2. Ensure `ffmpeg`, `ffprobe`, and `yt-dlp` are installed on system `PATH` (or placed in `apps/api/bin/`).
  3. Push schema & seed defaults: `npm.cmd run db:push` and `npm.cmd run db:seed`.
  4. Start both API (`http://localhost:4000`) and Web Studio (`http://localhost:5173`): `npm.cmd run dev`.
