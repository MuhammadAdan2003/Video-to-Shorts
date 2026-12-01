import fs from 'node:fs/promises';
import type PgBoss from 'pg-boss';
import { Prisma } from '@prisma/client';
import type { CaptionWord, SplitScreenCropConfig, TranscriptData } from '@clip-batch/shared';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import {
  QUEUE_NAMES,
  enqueueAnalyzeMoments,
  enqueueRenderClip,
  type AnalyzeMomentsJobPayload,
  type IngestVideoJobPayload,
  type RenderClipJobPayload,
} from './boss.js';
import { downloadYouTubeVideo } from '../services/ytdlp.service.js';
import { extractAndChunkAudio } from '../services/audio.service.js';
import {
  sliceCaptionWordsForClip,
  transcribeAudioChunks,
} from '../services/transcribe.service.js';
import { analyzeViralMomentsWithGemini } from '../services/gemini.service.js';
import { writeAssSubtitleFile } from '../services/subtitle.service.js';
import {
  extractClipPosterThumbnail,
  renderShortClipMp4,
} from '../services/ffmpeg.service.js';
import {
  ensureVideoExportFolder,
  prepareClipExportPaths,
  updateVideoExportManifest,
  writeClipMetadataTxt,
} from '../services/export.service.js';

/**
 * Worker 1: `ingest-video`
 * - Downloads YouTube source video via `yt-dlp`
 * - Extracts 16kHz mono MP3 & chunks into 15-min segments if > 20 MB
 * - Transcribes each chunk via Groq Whisper (`whisper-large-v3-turbo`) & merges exact `ffprobe` offsets
 * - Saves `transcriptJson` and enqueues `analyze-moments`
 */
export async function processIngestVideoJob(videoId: string): Promise<void> {
  const video = await prisma.sourceVideo.findUnique({ where: { id: videoId } });
  if (!video) return;

  try {
    await prisma.sourceVideo.update({
      where: { id: videoId },
      data: {
        status: 'DOWNLOADING',
        progress: 5,
        errorMessage: null,
      },
    });

    const downloaded = await downloadYouTubeVideo(video.id, video.youtubeUrl);

    const { videoExportDirRel } = await ensureVideoExportFolder({
      id: video.id,
      title: downloaded.title,
      youtubeId: downloaded.youtubeId,
      exportDirPath: video.exportDirPath,
      createdAt: video.createdAt,
    });

    await prisma.sourceVideo.update({
      where: { id: videoId },
      data: {
        title: downloaded.title,
        channelName: downloaded.channelName,
        durationSec: downloaded.durationSec,
        thumbnailUrl: downloaded.thumbnailUrl,
        sourceFilePath: downloaded.sourceFilePath,
        exportDirPath: videoExportDirRel,
        status: 'TRANSCRIBING',
        progress: 18,
      },
    });

    const preparedAudio = await extractAndChunkAudio(video.id, downloaded.sourceFilePath);

    // If yt-dlp metadata had 0 duration, use ffprobe's exact duration
    if (!downloaded.durationSec || downloaded.durationSec <= 0) {
      await prisma.sourceVideo.update({
        where: { id: videoId },
        data: { durationSec: preparedAudio.totalDurationSec },
      });
    }

    const transcript = await transcribeAudioChunks(
      preparedAudio.chunks,
      async (completed, total) => {
        const pct = 18 + Math.round((completed / Math.max(1, total)) * 12);
        await prisma.sourceVideo.update({
          where: { id: videoId },
          data: { progress: Math.min(30, pct) },
        });
      }
    );

    // Clean up temporary audio chunks after transcription succeeds
    await fs.rm(preparedAudio.workAudioDir, { recursive: true, force: true }).catch(() => {});

    await prisma.sourceVideo.update({
      where: { id: videoId },
      data: {
        transcriptJson: transcript as unknown as Prisma.InputJsonValue,
        status: 'ANALYZING',
        progress: 32,
      },
    });

    await enqueueAnalyzeMoments(video.id);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[ingest-video] failed for video ${videoId}:`, message);
    await prisma.sourceVideo.update({
      where: { id: videoId },
      data: {
        status: 'FAILED',
        errorMessage: message,
      },
    });
  }
}

/**
 * Worker 2: `analyze-moments`
 * - Sends compact timestamped transcript to Gemini (`gemini-2.5-flash`) with `GeminiKeyRotator`
 * - Post-processes & validates 10-15 non-overlapping viral clips
 * - Creates `ShortClip` records in PostgreSQL with sliced `captionWordsJson`
 * - Enqueues `render-clip` for every clip
 */
export async function processAnalyzeMomentsJob(videoId: string): Promise<void> {
  const video = await prisma.sourceVideo.findUnique({
    where: { id: videoId },
    include: { layoutPreset: true },
  });
  if (!video) return;

  try {
    await prisma.sourceVideo.update({
      where: { id: videoId },
      data: {
        status: 'ANALYZING',
        progress: 35,
        errorMessage: null,
      },
    });

    const transcript = video.transcriptJson as unknown as TranscriptData | null;
    if (!transcript || !Array.isArray(transcript.segments)) {
      throw new Error('Missing transcript data on SourceVideo.');
    }

    const rankedClips = await analyzeViralMomentsWithGemini({
      videoTitle: video.title || video.youtubeId,
      channelName: video.channelName || 'Creator',
      videoDurationSec: video.durationSec || 600,
      requestedCount: video.requestedCount,
      minClipSec: video.minClipSec,
      maxClipSec: video.maxClipSec,
      transcript,
    });

    if (rankedClips.length === 0) {
      throw new Error('Gemini analysis returned zero valid non-overlapping clips.');
    }

    const defaultFraming = video.layoutPreset?.framingMode ?? 'SPLIT_SCREEN';

    // Remove any existing pending clips if re-analyzing
    await prisma.shortClip.deleteMany({ where: { sourceVideoId: video.id } });

    const createdClipIds: string[] = [];

    for (const clip of rankedClips) {
      const clipWords = sliceCaptionWordsForClip(
        transcript.words || [],
        clip.startSec,
        clip.endSec
      );

      const created = await prisma.shortClip.create({
        data: {
          sourceVideoId: video.id,
          rank: clip.rank,
          viralityScore: clip.viralityScore,
          reason: clip.reason,
          startSec: clip.startSec,
          endSec: clip.endSec,
          durationSec: clip.durationSec,
          framingMode: defaultFraming,
          hookHeadline: clip.hookHeadline,
          ytTitle: clip.ytTitle,
          ytDescription: clip.ytDescription,
          ytHashtags: clip.ytHashtags,
          captionWordsJson: clipWords as unknown as Prisma.InputJsonValue,
          status: 'PENDING',
        },
      });

      createdClipIds.push(created.id);
    }

    await prisma.sourceVideo.update({
      where: { id: video.id },
      data: {
        status: 'RENDERING',
        progress: 40,
      },
    });

    await updateVideoExportManifest(video.id);

    for (const clipId of createdClipIds) {
      await enqueueRenderClip(clipId);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[analyze-moments] failed for video ${videoId}:`, message);
    await prisma.sourceVideo.update({
      where: { id: videoId },
      data: {
        status: 'FAILED',
        errorMessage: message,
      },
    });
  }
}

/**
 * Recomputes `SourceVideo.progress` (`40 + Math.round((doneCount / totalCount) * 60)`)
 * and updates `SourceVideo.status` (`COMPLETED`, `PARTIAL`, or `FAILED`) when all sibling clips settle.
 */
export async function syncSourceVideoRenderProgress(sourceVideoId: string): Promise<void> {
  const clips = await prisma.shortClip.findMany({
    where: { sourceVideoId },
    select: { status: true },
  });

  const totalCount = clips.length;
  if (totalCount === 0) return;

  const succeededCount = clips.filter(
    (c) => c.status === 'READY' || c.status === 'UPLOADED'
  ).length;
  const failedCount = clips.filter((c) => c.status === 'FAILED').length;
  const settledCount = succeededCount + failedCount;

  const progress = Math.min(100, 40 + Math.round((settledCount / totalCount) * 60));

  if (settledCount < totalCount) {
    await prisma.sourceVideo.update({
      where: { id: sourceVideoId },
      data: {
        status: 'RENDERING',
        progress,
      },
    });
    return;
  }

  // All clips have settled
  const finalStatus =
    succeededCount === totalCount
      ? 'COMPLETED'
      : succeededCount > 0
      ? 'PARTIAL'
      : 'FAILED';

  await prisma.sourceVideo.update({
    where: { id: sourceVideoId },
    data: {
      status: finalStatus,
      progress: 100,
    },
  });

  // Check if user wants to delete the large source video after all clips complete
  if (finalStatus === 'COMPLETED') {
    const setting = await prisma.appSetting.findUnique({ where: { id: 'default' } });
    if (setting && !setting.keepSourceVideo) {
      const video = await prisma.sourceVideo.findUnique({ where: { id: sourceVideoId } });
      if (video?.sourceFilePath) {
        await fs.rm(video.sourceFilePath, { force: true }).catch(() => {});
      }
    }
  }
}

/**
 * Worker 3: `render-clip`
 * - Generates word-highlighted `.ass` subtitle file (with optional 3.5s Hook Banner)
 * - Runs `ffmpeg` 1080x1920 30fps render for the clip's `framingMode`
 * - Extracts 1-frame `.jpg` poster thumbnail
 * - Writes `.txt` upload metadata file and updates `manifest.json`
 * - Updates sibling progress & parent `SourceVideo` status
 */
export async function processRenderClipJob(clipId: string): Promise<void> {
  const clip = await prisma.shortClip.findUnique({
    where: { id: clipId },
    include: {
      sourceVideo: {
        include: {
          layoutPreset: true,
        },
      },
    },
  });

  if (!clip) return;

  const video = clip.sourceVideo;

  try {
    await prisma.shortClip.update({
      where: { id: clip.id },
      data: {
        status: 'RENDERING',
        errorMessage: null,
      },
    });

    if (!video.sourceFilePath) {
      throw new Error('Source video file path is missing.');
    }

    const preset = video.layoutPreset;
    const words = Array.isArray(clip.captionWordsJson)
      ? (clip.captionWordsJson as unknown as CaptionWord[])
      : [];

    const assSubtitlePath = await writeAssSubtitleFile({
      clipId: clip.id,
      words,
      clipDurationSec: clip.durationSec,
      framingMode: clip.framingMode,
      highlightColor: preset?.captionColor ?? '&H0000FFFF',
      fontSize: preset?.captionFontSize ?? 72,
      marginV: preset?.captionMarginV ?? 380,
      showHookBanner: preset?.showHookBanner ?? true,
      hookHeadline: clip.hookHeadline,
    });

    const exportPaths = await prepareClipExportPaths({
      video: {
        id: video.id,
        title: video.title,
        youtubeId: video.youtubeId,
        exportDirPath: video.exportDirPath,
        createdAt: video.createdAt,
      },
      clip: {
        rank: clip.rank,
        ytTitle: clip.ytTitle,
        outputFilePath: clip.outputFilePath,
        metadataFilePath: clip.metadataFilePath,
      },
    });

    if (video.exportDirPath !== exportPaths.videoExportDirRel) {
      await prisma.sourceVideo.update({
        where: { id: video.id },
        data: { exportDirPath: exportPaths.videoExportDirRel },
      });
    }

    const cropConfig = (preset?.cropConfigJson as SplitScreenCropConfig | null) ?? null;

    await renderShortClipMp4({
      clipId: clip.id,
      sourceFilePath: video.sourceFilePath,
      startSec: clip.startSec,
      durationSec: clip.durationSec,
      framingMode: clip.framingMode,
      cropConfig,
      assSubtitlePath,
      outputMp4Path: exportPaths.mp4AbsPath,
    });

    const thumbnailRelPath = await extractClipPosterThumbnail(
      clip.id,
      exportPaths.mp4AbsPath,
      clip.durationSec
    );

    await writeClipMetadataTxt({
      txtAbsPath: exportPaths.txtAbsPath,
      videoTitle: video.title,
      youtubeUrl: video.youtubeUrl,
      rank: clip.rank,
      viralityScore: clip.viralityScore,
      startSec: clip.startSec,
      endSec: clip.endSec,
      durationSec: clip.durationSec,
      hookHeadline: clip.hookHeadline,
      ytTitle: clip.ytTitle,
      ytDescription: clip.ytDescription,
      ytHashtags: clip.ytHashtags,
      reason: clip.reason,
    });

    await prisma.shortClip.update({
      where: { id: clip.id },
      data: {
        status: 'READY',
        outputFilePath: exportPaths.mp4RelPath,
        metadataFilePath: exportPaths.txtRelPath,
        thumbnailPath: thumbnailRelPath,
        errorMessage: null,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[render-clip] failed for clip ${clipId}:`, message);
    await prisma.shortClip.update({
      where: { id: clip.id },
      data: {
        status: 'FAILED',
        errorMessage: message,
      },
    });
  } finally {
    await syncSourceVideoRenderProgress(video.id);
    await updateVideoExportManifest(video.id).catch(() => {});
  }
}

/**
 * Registers `ingest-video`, `analyze-moments`, and `render-clip` workers on pg-boss.
 */
export async function registerQueueWorkers(boss: PgBoss): Promise<void> {
  await boss.work<IngestVideoJobPayload>(
    QUEUE_NAMES.INGEST_VIDEO,
    { batchSize: 1 },
    async (jobs) => {
      for (const job of jobs) {
        if (job.data?.videoId) {
          await processIngestVideoJob(job.data.videoId);
        }
      }
    }
  );

  await boss.work<AnalyzeMomentsJobPayload>(
    QUEUE_NAMES.ANALYZE_MOMENTS,
    { batchSize: 1 },
    async (jobs) => {
      for (const job of jobs) {
        if (job.data?.videoId) {
          await processAnalyzeMomentsJob(job.data.videoId);
        }
      }
    }
  );

  const concurrency = Math.max(1, env.FFMPEG_CONCURRENCY);
  for (let i = 0; i < concurrency; i++) {
    await boss.work<RenderClipJobPayload>(
      QUEUE_NAMES.RENDER_CLIP,
      { batchSize: 1 },
      async (jobs) => {
        for (const job of jobs) {
          if (job.data?.clipId) {
            await processRenderClipJob(job.data.clipId);
          }
        }
      }
    );
  }
}
