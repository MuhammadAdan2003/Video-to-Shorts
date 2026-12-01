import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import { resolveBinaryCommand, runProcess } from '../utils/process.js';

export const MAX_SINGLE_AUDIO_BYTES = 20 * 1024 * 1024; // 20 MB threshold (Groq hard limit is 25 MB)
export const CHUNK_SEGMENT_SECONDS = 900; // 15-minute chunks

export interface AudioChunkInfo {
  chunkIndex: number;
  filePath: string;
  durationSec: number;
  offsetSec: number;
}

export interface PreparedAudioResult {
  workAudioDir: string;
  fullAudioPath: string;
  totalDurationSec: number;
  chunks: AudioChunkInfo[];
}

/**
 * Probes the exact duration (in seconds) of any media file using `ffprobe`.
 */
export async function probeMediaDurationSec(filePath: string): Promise<number> {
  const ffprobeCmd = resolveBinaryCommand('ffprobe');
  const { stdout } = await runProcess(
    ffprobeCmd,
    [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      filePath,
    ],
    { timeoutMs: 30_000 }
  );

  const val = Number.parseFloat(stdout.trim());
  if (!Number.isFinite(val) || val <= 0) {
    throw new Error(`Unable to determine media duration via ffprobe for ${filePath}`);
  }
  return val;
}

/**
 * Computes cumulative `offsetSec` for a sequence of chunk durations so multi-chunk
 * transcriptions never drift across 2+ hour videos.
 */
export function buildAccumulatedChunkOffsets(
  chunks: Array<{ filePath: string; durationSec: number }>
): AudioChunkInfo[] {
  let runningOffset = 0;
  return chunks.map((chunk, idx) => {
    const info: AudioChunkInfo = {
      chunkIndex: idx,
      filePath: chunk.filePath,
      durationSec: chunk.durationSec,
      offsetSec: Number(runningOffset.toFixed(4)),
    };
    runningOffset += chunk.durationSec;
    return info;
  });
}

/**
 * Extracts a 16000Hz mono 48kbps MP3 from the source video.
 * If the MP3 exceeds 20 MB, splits it into 900-second (15-min) chunks and measures each chunk's
 * exact duration with `ffprobe`.
 */
export async function extractAndChunkAudio(
  videoId: string,
  sourceVideoPath: string
): Promise<PreparedAudioResult> {
  const workAudioDir = path.join(env.AUDIO_DIR_ABS, videoId);
  await fs.rm(workAudioDir, { recursive: true, force: true }).catch(() => {});
  await fs.mkdir(workAudioDir, { recursive: true });

  const fullAudioPath = path.join(workAudioDir, 'full_audio.mp3');
  const ffmpegCmd = resolveBinaryCommand('ffmpeg');

  await runProcess(
    ffmpegCmd,
    [
      '-y',
      '-i',
      sourceVideoPath,
      '-vn',
      '-ac',
      '1',
      '-ar',
      '16000',
      '-b:a',
      '48k',
      fullAudioPath,
    ],
    { timeoutMs: 20 * 60 * 1000 }
  );

  const stat = await fs.stat(fullAudioPath);
  const totalDurationSec = await probeMediaDurationSec(fullAudioPath);

  if (stat.size <= MAX_SINGLE_AUDIO_BYTES) {
    return {
      workAudioDir,
      fullAudioPath,
      totalDurationSec,
      chunks: [
        {
          chunkIndex: 0,
          filePath: fullAudioPath,
          durationSec: totalDurationSec,
          offsetSec: 0,
        },
      ],
    };
  }

  // File exceeds 20 MB -> split into 900-second segments without re-encoding
  const chunkPattern = path.join(workAudioDir, 'chunk_%03d.mp3');
  await runProcess(
    ffmpegCmd,
    [
      '-y',
      '-i',
      fullAudioPath,
      '-f',
      'segment',
      '-segment_time',
      String(CHUNK_SEGMENT_SECONDS),
      '-c',
      'copy',
      chunkPattern,
    ],
    { timeoutMs: 10 * 60 * 1000 }
  );

  const entries = await fs.readdir(workAudioDir);
  const chunkFiles = entries
    .filter((name) => /^chunk_\d{3}\.mp3$/i.test(name))
    .sort((a, b) => a.localeCompare(b))
    .map((name) => path.join(workAudioDir, name));

  if (chunkFiles.length === 0) {
    throw new Error('FFmpeg audio segmentation produced zero chunk files.');
  }

  const rawChunks: Array<{ filePath: string; durationSec: number }> = [];
  for (const chunkFile of chunkFiles) {
    const durationSec = await probeMediaDurationSec(chunkFile);
    rawChunks.push({ filePath: chunkFile, durationSec });
  }

  const chunks = buildAccumulatedChunkOffsets(rawChunks);

  return {
    workAudioDir,
    fullAudioPath,
    totalDurationSec,
    chunks,
  };
}
