import fs from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '../db/prisma.js';
import { getOrCreateAppSettings, resolveExportBaseDir } from '../routes/settings.routes.js';
import {
  assertPathInsideBase,
  formatRankPrefix,
  slugify,
  toPosixRelativePath,
} from '../utils/paths.js';
import { formatDateYyyyMmDd, formatTimestampMmSs } from '../utils/time.js';

export interface ClipExportPaths {
  exportBaseAbs: string;
  videoExportDirAbs: string;
  videoExportDirRel: string;
  mp4AbsPath: string;
  mp4RelPath: string;
  txtAbsPath: string;
  txtRelPath: string;
}

/**
 * Ensures the organized local export folder exists for a `SourceVideo`:
 * `EXPORT_DIR/<YYYY-MM-DD>_<video-slug>_<videoIdShort>/`
 */
export async function ensureVideoExportFolder(video: {
  id: string;
  title: string | null;
  youtubeId: string;
  exportDirPath: string | null;
  createdAt: Date;
}): Promise<{ exportBaseAbs: string; videoExportDirAbs: string; videoExportDirRel: string }> {
  const setting = await getOrCreateAppSettings();
  const exportBaseAbs = resolveExportBaseDir(setting.exportBaseDir);
  await fs.mkdir(exportBaseAbs, { recursive: true });

  let folderName: string;
  if (video.exportDirPath) {
    const candidateAbs = path.isAbsolute(video.exportDirPath)
      ? video.exportDirPath
      : path.resolve(exportBaseAbs, video.exportDirPath);
    const safeAbs = assertPathInsideBase(candidateAbs, exportBaseAbs);
    folderName = toPosixRelativePath(exportBaseAbs, safeAbs);
  } else {
    const datePrefix = formatDateYyyyMmDd(video.createdAt);
    const titleSlug = slugify(video.title || video.youtubeId, 42);
    const idShort = video.id.slice(-6);
    folderName = `${datePrefix}_${titleSlug}_${idShort}`;
  }

  const videoExportDirAbs = assertPathInsideBase(
    path.resolve(exportBaseAbs, folderName),
    exportBaseAbs
  );
  await fs.mkdir(videoExportDirAbs, { recursive: true });

  return {
    exportBaseAbs,
    videoExportDirAbs,
    videoExportDirRel: folderName,
  };
}

/**
 * Computes the target `.mp4` and `.txt` file paths for a clip inside its video's export directory.
 * Also removes any superseded `<rank>_*.mp4` or `<rank>_*.txt` files if the clip's title changed on re-render.
 */
export async function prepareClipExportPaths(params: {
  video: {
    id: string;
    title: string | null;
    youtubeId: string;
    exportDirPath: string | null;
    createdAt: Date;
  };
  clip: {
    rank: number;
    ytTitle: string;
    outputFilePath: string | null;
    metadataFilePath: string | null;
  };
}): Promise<ClipExportPaths> {
  const { video, clip } = params;
  const { exportBaseAbs, videoExportDirAbs, videoExportDirRel } =
    await ensureVideoExportFolder(video);

  const rankPrefix = formatRankPrefix(clip.rank);
  const clipSlug = slugify(clip.ytTitle || `short-${rankPrefix}`, 44);
  const baseFilename = `${rankPrefix}_${clipSlug}`;

  const mp4AbsPath = assertPathInsideBase(
    path.join(videoExportDirAbs, `${baseFilename}.mp4`),
    exportBaseAbs
  );
  const txtAbsPath = assertPathInsideBase(
    path.join(videoExportDirAbs, `${baseFilename}.txt`),
    exportBaseAbs
  );

  // Clean up previous files for this clip if the slug/filename changed during re-render
  if (clip.outputFilePath) {
    const prevMp4Abs = path.resolve(exportBaseAbs, clip.outputFilePath);
    if (prevMp4Abs !== mp4AbsPath) {
      await fs.rm(prevMp4Abs, { force: true }).catch(() => {});
    }
  }
  if (clip.metadataFilePath) {
    const prevTxtAbs = path.resolve(exportBaseAbs, clip.metadataFilePath);
    if (prevTxtAbs !== txtAbsPath) {
      await fs.rm(prevTxtAbs, { force: true }).catch(() => {});
    }
  }

  return {
    exportBaseAbs,
    videoExportDirAbs,
    videoExportDirRel,
    mp4AbsPath,
    mp4RelPath: toPosixRelativePath(exportBaseAbs, mp4AbsPath),
    txtAbsPath,
    txtRelPath: toPosixRelativePath(exportBaseAbs, txtAbsPath),
  };
}

/**
 * Formats and writes the human-friendly copy-paste `.txt` upload metadata file alongside the `.mp4`.
 */
export async function writeClipMetadataTxt(params: {
  txtAbsPath: string;
  videoTitle: string | null;
  youtubeUrl: string;
  rank: number;
  viralityScore: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  hookHeadline: string | null;
  ytTitle: string;
  ytDescription: string;
  ytHashtags: string[];
  reason: string | null;
}): Promise<void> {
  const hashtagsLine = params.ytHashtags
    .map((t) => (t.startsWith('#') ? t : `#${t}`))
    .join(' ');

  const content = [
    `================================================================`,
    `YOUTUBE SHORT #${formatRankPrefix(params.rank)} — UPLOAD METADATA`,
    `================================================================`,
    ``,
    `TITLE (Copy & Paste):`,
    `${params.ytTitle}`,
    ``,
    `DESCRIPTION + HASHTAGS (Copy & Paste):`,
    `${params.ytDescription}`,
    ``,
    `${hashtagsLine}`,
    ``,
    `----------------------------------------------------------------`,
    `CLIP DETAILS:`,
    `- On-Screen Hook Banner : ${params.hookHeadline || 'N/A'}`,
    `- Virality Score        : ${params.viralityScore} / 100`,
    `- Why It Works          : ${params.reason || 'High-retention standalone moment'}`,
    `- Source Timestamp      : ${formatTimestampMmSs(params.startSec)} -> ${formatTimestampMmSs(params.endSec)} (${params.durationSec.toFixed(1)}s)`,
    `- Source Video          : ${params.videoTitle || 'YouTube Video'} (${params.youtubeUrl})`,
    `================================================================`,
    ``,
  ].join('\n');

  await fs.writeFile(params.txtAbsPath, content, 'utf8');
}

/**
 * Writes or updates `manifest.json` inside the video's export directory after any clip completes.
 */
export async function updateVideoExportManifest(videoId: string): Promise<void> {
  const video = await prisma.sourceVideo.findUnique({
    where: { id: videoId },
    include: {
      layoutPreset: true,
      clips: {
        orderBy: { rank: 'asc' },
      },
    },
  });

  if (!video) return;

  const { videoExportDirAbs } = await ensureVideoExportFolder(video);
  const manifestPath = path.join(videoExportDirAbs, 'manifest.json');

  const manifest = {
    generatedAt: new Date().toISOString(),
    video: {
      id: video.id,
      youtubeUrl: video.youtubeUrl,
      youtubeId: video.youtubeId,
      title: video.title,
      channelName: video.channelName,
      durationSec: video.durationSec,
      status: video.status,
      layoutPreset: video.layoutPreset?.name ?? null,
    },
    clips: video.clips.map((c) => ({
      id: c.id,
      rank: c.rank,
      viralityScore: c.viralityScore,
      status: c.status,
      startSec: c.startSec,
      endSec: c.endSec,
      durationSec: c.durationSec,
      framingMode: c.framingMode,
      hookHeadline: c.hookHeadline,
      ytTitle: c.ytTitle,
      ytDescription: c.ytDescription,
      ytHashtags: c.ytHashtags,
      reason: c.reason,
      mp4File: c.outputFilePath ? path.basename(c.outputFilePath) : null,
      metadataTxtFile: c.metadataFilePath ? path.basename(c.metadataFilePath) : null,
      uploadedAt: c.uploadedAt ? c.uploadedAt.toISOString() : null,
    })),
  };

  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
}
