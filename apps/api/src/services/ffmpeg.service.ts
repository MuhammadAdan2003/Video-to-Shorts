import fs from 'node:fs/promises';
import path from 'node:path';
import { FramingMode, type SplitScreenCropConfig } from '@clip-batch/shared';
import { env } from '../config/env.js';
import { escapeFfmpegFilterPath } from '../utils/paths.js';
import { resolveBinaryCommand, runProcess } from '../utils/process.js';

export interface RenderShortVideoParams {
  clipId: string;
  sourceFilePath: string;
  startSec: number;
  durationSec: number;
  framingMode: FramingMode;
  cropConfig?: SplitScreenCropConfig | null;
  assSubtitlePath: string;
  outputMp4Path: string;
}

/**
 * Builds the exact `-filter_complex` graph for rendering a `1080x1920` vertical Short
 * with burned-in `.ass` captions across all 3 framing modes:
 * - `CENTER_CROP`
 * - `BLUR_FIT`
 * - `SPLIT_SCREEN`
 */
export function buildFfmpegFilterComplex(params: {
  framingMode: FramingMode;
  cropConfig?: SplitScreenCropConfig | null;
  assSubtitlePath: string;
}): string {
  const { framingMode, cropConfig, assSubtitlePath } = params;
  const escapedAssPath = escapeFfmpegFilterPath(assSubtitlePath);

  if (framingMode === FramingMode.BLUR_FIT) {
    return [
      `[0:v]split=2[bg][fg]`,
      `[bg]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=20:5[bgblur]`,
      `[fg]scale=1080:1920:force_original_aspect_ratio=decrease[fgscaled]`,
      `[bgblur][fgscaled]overlay=(W-w)/2:(H-h)/2,ass='${escapedAssPath}',fps=30,format=yuv420p[vout]`,
    ].join(';');
  }

  if (framingMode === FramingMode.SPLIT_SCREEN) {
    const cam = cropConfig?.cam ?? { x: 0, y: 0, w: 0.28, h: 0.35 };
    const main = cropConfig?.main ?? { x: 0.15, y: 0, w: 0.7, h: 1.0 };

    const camW = Math.max(0.05, Math.min(1, Number(cam.w) || 0.28)).toFixed(4);
    const camH = Math.max(0.05, Math.min(1, Number(cam.h) || 0.35)).toFixed(4);
    const camX = Math.max(0, Math.min(1 - Number(camW), Number(cam.x) || 0)).toFixed(4);
    const camY = Math.max(0, Math.min(1 - Number(camH), Number(cam.y) || 0)).toFixed(4);

    const mainW = Math.max(0.05, Math.min(1, Number(main.w) || 0.7)).toFixed(4);
    const mainH = Math.max(0.05, Math.min(1, Number(main.h) || 1.0)).toFixed(4);
    const mainX = Math.max(0, Math.min(1 - Number(mainW), Number(main.x) || 0.15)).toFixed(4);
    const mainY = Math.max(0, Math.min(1 - Number(mainH), Number(main.y) || 0)).toFixed(4);

    return [
      `[0:v]split=2[cam_in][main_in]`,
      `[cam_in]crop=iw*${camW}:ih*${camH}:iw*${camX}:ih*${camY},scale=1080:960:force_original_aspect_ratio=increase,crop=1080:960[top]`,
      `[main_in]crop=iw*${mainW}:ih*${mainH}:iw*${mainX}:ih*${mainY},scale=1080:960:force_original_aspect_ratio=increase,crop=1080:960[bottom]`,
      `[top][bottom]vstack=inputs=2,ass='${escapedAssPath}',fps=30,format=yuv420p[vout]`,
    ].join(';');
  }

  // Default: CENTER_CROP
  return `[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,ass='${escapedAssPath}',fps=30,format=yuv420p[vout]`;
}

/**
 * Renders a single `1080x1920` 30fps H.264/AAC Short clip using fast input seeking (`-ss` before `-i`),
 * burned-in `.ass` subtitles, and `loudnorm` audio normalization.
 */
export async function renderShortClipMp4(params: RenderShortVideoParams): Promise<void> {
  const {
    sourceFilePath,
    startSec,
    durationSec,
    framingMode,
    cropConfig,
    assSubtitlePath,
    outputMp4Path,
  } = params;

  await fs.mkdir(path.dirname(outputMp4Path), { recursive: true });

  const filterComplex = buildFfmpegFilterComplex({
    framingMode,
    cropConfig,
    assSubtitlePath,
  });

  const ffmpegCmd = resolveBinaryCommand('ffmpeg');

  const args = [
    '-y',
    '-ss',
    startSec.toFixed(3),
    '-i',
    sourceFilePath,
    '-t',
    durationSec.toFixed(3),
    '-filter_complex',
    filterComplex,
    '-map',
    '[vout]',
    '-map',
    '0:a?',
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    '-crf',
    '22',
    '-tune',
    'fastdecode',
    '-threads',
    '0',
    '-pix_fmt',
    'yuv420p',
    '-r',
    '30',
    '-af',
    'loudnorm=I=-16:TP=-1.5:LRA=11:linear=true',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    outputMp4Path,
  ];

  await runProcess(ffmpegCmd, args, {
    timeoutMs: 15 * 60 * 1000,
  });
}

/**
 * Extracts a 1-frame JPEG poster thumbnail from the rendered Short at `1.5s` (or midpoint if shorter)
 * and saves it to `WORK_DIR/thumbs/<clipId>.jpg`. Returns the relative filename `<clipId>.jpg`.
 */
export async function extractClipPosterThumbnail(
  clipId: string,
  renderedMp4Path: string,
  clipDurationSec: number
): Promise<string> {
  await fs.mkdir(env.THUMBS_DIR_ABS, { recursive: true });
  const thumbFilename = `${clipId}.jpg`;
  const thumbAbsPath = path.join(env.THUMBS_DIR_ABS, thumbFilename);

  const seekSec = clipDurationSec > 3 ? 1.5 : Math.max(0.2, clipDurationSec / 2);
  const ffmpegCmd = resolveBinaryCommand('ffmpeg');

  await runProcess(
    ffmpegCmd,
    [
      '-y',
      '-ss',
      seekSec.toFixed(2),
      '-i',
      renderedMp4Path,
      '-frames:v',
      '1',
      '-q:v',
      '2',
      thumbAbsPath,
    ],
    { timeoutMs: 60_000 }
  );

  return thumbFilename;
}
