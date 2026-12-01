# ClipBatch — YouTube URL to 10–15 Shorts Studio

**ClipBatch** is a full-stack TypeScript monorepo application that turns a single YouTube URL into **10 to 15 vertical (`1080x1920`) YouTube Shorts** with synced Hormozi-style word-highlighted `.ass` captions, AI viral moment selection via **Gemini (`gemini-2.5-flash`)**, word-level transcription via **Groq Whisper (`whisper-large-v3-turbo`)**, local organized folder exports (`.mp4` + copy-paste `.txt` upload metadata + `manifest.json`), and a dark creator-studio web UI.

---

## Key Features

- **1-Click Batch Generation (10–15 Shorts):** Paste any YouTube URL, choose your target clip count (`10..15`), framing preset, and clip duration range (`25s..58s`).
- **Long-Video Audio Chunking & Zero-Drift Timestamps:** Automatically extracts `16kHz` mono `48kbps` MP3 and splits recordings `> 20 MB` into 15-minute segments, measuring each chunk with `ffprobe` so word timestamps never drift on 2+ hour podcasts or streams.
- **Gemini Multi-Key Round-Robin Failover (`GeminiKeyRotator`):** Supports comma-separated `GEMINI_API_KEYS` with automatic retry across keys on HTTP `429` / quota limits, plus TypeScript post-processing for bounds clamping, minimum clip duration (`>= 15s`), and overlap removal.
- **3 Vertical (`1080x1920` @ 30fps) Framing Modes:**
  - `CENTER_CROP`: Full-height center talking head crop.
  - `SPLIT_SCREEN`: Top facecam (`1080x768`) stacked over bottom main content (`1080x1152`) with customizable crop coordinates.
  - `BLUR_FIT`: Full `16:9` frame centered over a Gaussian-blurred `1080x1920` background.
- **Hormozi-Style Word-Highlighted `.ass` Captions + Top Hook Banner:** Groups spoken words into 3–4 word punchy chunks with active-word color highlighting and an optional `0.0s–3.5s` top hook headline banner (`Alignment=8, MarginV=160`).
- **Organized Local Export Folders:**
  - Saves every batch to `exports/<YYYY-MM-DD>_<video-slug>_<videoIdShort>/`
  - Contains `01_<clip-slug>.mp4`, `01_<clip-slug>.txt` (copy-paste Title, Description, Hashtags, Virality Score, Source Timestamp), and `manifest.json`.
  - Includes **Open Local Folder** (in Windows Explorer / Finder), **Download Batch ZIP**, and a slide-over **Trim / Caption / Framing Editor** with 1-click re-rendering.

---

## Tech Stack

- **Monorepo:** `npm` workspaces (`packages/shared`, `apps/api`, `apps/web`)
- **Backend (`apps/api`):** Node.js v22+, Fastify, `fastify-type-provider-zod`, Prisma ORM, PostgreSQL, `pg-boss` (PostgreSQL-backed job queues — no Redis required)
- **AI & Media:** `@google/genai` (`gemini-2.5-flash`), `groq-sdk` (`whisper-large-v3-turbo`), `yt-dlp`, `ffmpeg`, `ffprobe`, `archiver`
- **Frontend (`apps/web`):** React 19, Vite, Tailwind CSS, `@tanstack/react-router`, `@tanstack/react-query`, `@tanstack/react-table`, `lucide-react`, `sonner`

---

## Prerequisites

1. **Node.js v22+**
2. **PostgreSQL 15+** running locally or via connection string
3. **External Media Binaries** available on your system `PATH` (or placed inside `apps/api/bin/`):
   - `ffmpeg` and `ffprobe`
   - `yt-dlp`
   *(On Windows with WinGet: `winget install Gyan.FFmpeg` and `winget install yt-dlp.yt-dlp`)*

---

## Setup & Running Locally

### 1. Configure Environment Variables

Copy `.env.example` to `.env` in the repository root (and `apps/api/.env` for Prisma CLI):

```bash
cp .env.example .env
cp .env apps/api/.env
```

Edit `.env` with your PostgreSQL credentials and API keys:

```env
DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/clipbatch?schema=public"
PORT=4000
HOST=0.0.0.0
CORS_ORIGIN="http://localhost:5173"

# Comma-separated Gemini API keys for round-robin rotation
GEMINI_API_KEYS="AIzaSyYourKey1,AIzaSyYourKey2"

# Groq API key for whisper-large-v3-turbo
GROQ_API_KEY="gsk_YourGroqKey"

WORK_DIR="./storage"
EXPORT_DIR="./exports"
FFMPEG_CONCURRENCY=2
```

### 2. Install Dependencies & Generate Prisma Client

> **Windows PowerShell Note:** If PowerShell script execution policy blocks `npm.ps1`, use `npm.cmd` instead of `npm`.

```bash
npm.cmd install
npm.cmd run db:generate
```

### 3. Push Database Schema & Seed Default Presets

```bash
npm.cmd run db:push
npm.cmd run db:seed
```

This seeds the default `AppSetting` record and 3 `LayoutPreset`s:
- **Center Talking Head** (`CENTER_CROP`, Default)
- **Split-Screen Streamer** (`SPLIT_SCREEN`)
- **Blurred Full Frame** (`BLUR_FIT`)

### 4. Start Development Servers (API + Web Studio)

```bash
npm.cmd run dev
```

- **Web Studio UI:** http://localhost:5173
- **Fastify API & Media Server:** http://localhost:4000
- **Live System Health Check:** http://localhost:5173/settings (or `GET http://localhost:4000/api/health`)

---

## Scripts Reference

| Command | Description |
| :--- | :--- |
| `npm.cmd run dev` | Starts both `@clip-batch/api` (`:4000`) and `@clip-batch/web` (`:5173`) concurrently |
| `npm.cmd run dev:api` | Starts only the Fastify backend API & `pg-boss` workers |
| `npm.cmd run dev:web` | Starts only the Vite React frontend |
| `npm.cmd run typecheck` | Runs `tsc --noEmit` across `packages/shared`, `apps/api`, and `apps/web` |
| `npm.cmd run build` | Builds all workspaces including the production Vite bundle |
| `npm.cmd run db:push` | Pushes the Prisma schema to PostgreSQL |
| `npm.cmd run db:seed` | Seeds default `AppSetting` and 3 `LayoutPreset`s |
