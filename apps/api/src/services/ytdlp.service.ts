import fs from 'node:fs/promises';
import path from 'node:path';
import { extractYouTubeId } from '@clip-batch/shared';
import { env } from '../config/env.js';
import { resolveBinaryCommand, runProcess } from '../utils/process.js';

export interface YouTubeVideoMetadata {
  youtubeId: string;
  title: string;
  channelName: string;
  durationSec: number;
  thumbnailUrl: string;
}

export interface DownloadedSourceVideo extends YouTubeVideoMetadata {
  sourceFilePath: string;
}

/**
 * Validates a YouTube URL and extracts video metadata via `yt-dlp --dump-single-json --no-playlist`.
 */
export async function fetchYouTubeMetadata(youtubeUrl: string): Promise<YouTubeVideoMetadata> {
  const youtubeId = extractYouTubeId(youtubeUrl);
  if (!youtubeId) {
    throw new Error(`Invalid YouTube URL: ${youtubeUrl}`);
  }

  const ytdlpCmd = resolveBinaryCommand('yt-dlp');
  const { stdout } = await runProcess(
    ytdlpCmd,
    [
      '--dump-single-json',
      '--no-playlist',
      '--no-warnings',
      '--skip-download',
      youtubeUrl,
    ],
    { timeoutMs: 2 * 60 * 1000 }
  );

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(stdout.trim()) as Record<string, unknown>;
  } catch {
    throw new Error('Failed to parse JSON metadata returned by yt-dlp.');
  }

  const title =
    typeof parsed.title === 'string' && parsed.title.trim()
      ? parsed.title.trim()
      : `YouTube Video ${youtubeId}`;
  const channelName =
    typeof parsed.uploader === 'string' && parsed.uploader.trim()
      ? parsed.uploader.trim()
      : typeof parsed.channel === 'string' && parsed.channel.trim()
      ? parsed.channel.trim()
      : 'Unknown Channel';
  const durationSec =
    typeof parsed.duration === 'number' && parsed.duration > 0 ? parsed.duration : 0;
  const thumbnailUrl =
    typeof parsed.thumbnail === 'string' && parsed.thumbnail.trim()
      ? parsed.thumbnail.trim()
      : `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`;

  return {
    youtubeId,
    title,
    channelName,
    durationSec,
    thumbnailUrl,
  };
}

/**
 * Downloads the best up-to-1080p MP4 stream for a YouTube video into `WORK_DIR/sources/<videoId>.mp4`.
 */
export async function downloadYouTubeVideo(
  videoId: string,
  youtubeUrl: string
): Promise<DownloadedSourceVideo> {
  await fs.mkdir(env.SOURCES_DIR_ABS, { recursive: true });

  const metadata = await fetchYouTubeMetadata(youtubeUrl);
  const outputPath = path.join(env.SOURCES_DIR_ABS, `${videoId}.mp4`);

  // Remove any stale partial download for this videoId
  await fs.rm(outputPath, { force: true }).catch(() => {});

  const ytdlpCmd = resolveBinaryCommand('yt-dlp');
  const ffmpegCmd = resolveBinaryCommand('ffmpeg');

  const args = [
    '--no-playlist',
    '--no-warnings',
    '-f',
    'bestvideo[vcodec^=avc1][height<=1080]+bestaudio[ext=m4a]/bestvideo[height<=1080][ext=mp4]+bestaudio[ext=m4a]/best[height<=1080][ext=mp4]/best',
    '--merge-output-format',
    'mp4',
    '-o',
    outputPath,
  ];

  // If an explicit or bundled ffmpeg binary exists, pass its directory to yt-dlp
  if (path.isAbsolute(ffmpegCmd)) {
    args.push('--ffmpeg-location', path.dirname(ffmpegCmd));
  }

  args.push(youtubeUrl);

  await runProcess(ytdlpCmd, args, {
    timeoutMs: 45 * 60 * 1000,
  });

  // Verify the downloaded file exists and is non-empty
  const stat = await fs.stat(outputPath).catch(() => null);
  if (!stat || stat.size === 0) {
    throw new Error(`yt-dlp finished but output file was not found at ${outputPath}`);
  }

  return {
    ...metadata,
    sourceFilePath: outputPath,
  };
}
