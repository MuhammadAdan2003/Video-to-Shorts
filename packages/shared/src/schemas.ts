import { z } from 'zod';
import { ClipStatus, FramingMode, VideoStatus } from './enums.js';

export const FramingModeSchema = z.enum([
  FramingMode.CENTER_CROP,
  FramingMode.SPLIT_SCREEN,
  FramingMode.BLUR_FIT,
]);

export const VideoStatusSchema = z.enum([
  VideoStatus.QUEUED,
  VideoStatus.DOWNLOADING,
  VideoStatus.TRANSCRIBING,
  VideoStatus.ANALYZING,
  VideoStatus.RENDERING,
  VideoStatus.COMPLETED,
  VideoStatus.PARTIAL,
  VideoStatus.FAILED,
]);

export const ClipStatusSchema = z.enum([
  ClipStatus.PENDING,
  ClipStatus.RENDERING,
  ClipStatus.READY,
  ClipStatus.UPLOADED,
  ClipStatus.FAILED,
]);

export const CropRegionSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  w: z.number().min(0.05).max(1),
  h: z.number().min(0.05).max(1),
});

export const SplitScreenCropConfigSchema = z.object({
  cam: CropRegionSchema,
  main: CropRegionSchema.optional(),
});

export type SplitScreenCropConfig = z.infer<typeof SplitScreenCropConfigSchema>;

export const CaptionWordSchema = z.object({
  word: z.string(),
  start: z.number().min(0),
  end: z.number().min(0),
});

export type CaptionWord = z.infer<typeof CaptionWordSchema>;

export const TranscriptSegmentSchema = z.object({
  text: z.string(),
  start: z.number().min(0),
  end: z.number().min(0),
});

export type TranscriptSegment = z.infer<typeof TranscriptSegmentSchema>;

export const TranscriptDataSchema = z.object({
  words: z.array(CaptionWordSchema),
  segments: z.array(TranscriptSegmentSchema),
});

export type TranscriptData = z.infer<typeof TranscriptDataSchema>;

// YouTube URL helper regex
export const YOUTUBE_URL_REGEX =
  /^(https?:\/\/)?(www\.|m\.)?(youtube\.com\/(watch\?.*v=|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;

export function extractYouTubeId(url: string): string | null {
  try {
    const trimmed = url.trim();
    const match = trimmed.match(YOUTUBE_URL_REGEX);
    if (match && match[5]) {
      return match[5];
    }
    const parsed = new URL(trimmed);
    if (parsed.hostname.includes('youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      const candidate = parts[1];
      if ((parts[0] === 'shorts' || parts[0] === 'live' || parts[0] === 'embed') && candidate && /^[a-zA-Z0-9_-]{11}$/.test(candidate)) {
        return candidate;
      }
    }
    if (parsed.hostname === 'youtu.be') {
      const candidate = parsed.pathname.replace(/^\//, '').split('/')[0];
      if (candidate && /^[a-zA-Z0-9_-]{11}$/.test(candidate)) return candidate;
    }
    return null;
  } catch {
    return null;
  }
}

export const CreateVideoRequestSchema = z
  .object({
    youtubeUrl: z
      .string()
      .trim()
      .min(1, 'YouTube URL is required')
      .refine((val) => extractYouTubeId(val) !== null, {
        message: 'Must be a valid YouTube watch, share (youtu.be), or Shorts URL',
      }),
    requestedCount: z.number().int().min(10).max(15).default(12),
    minClipSec: z.number().int().min(15).max(45).default(25),
    maxClipSec: z.number().int().min(30).max(60).default(58),
    layoutPresetId: z.string().optional().nullable(),
    framingMode: FramingModeSchema.optional(),
  })
  .refine((data) => data.maxClipSec >= data.minClipSec + 5, {
    message: 'Max clip duration must be at least 5 seconds greater than min clip duration',
    path: ['maxClipSec'],
  });

export type CreateVideoRequest = z.infer<typeof CreateVideoRequestSchema>;

export const UpdateClipRequestSchema = z
  .object({
    startSec: z.number().min(0).optional(),
    endSec: z.number().min(1).optional(),
    framingMode: FramingModeSchema.optional(),
    hookHeadline: z.string().max(120).nullable().optional(),
    ytTitle: z.string().min(1).max(100).optional(),
    ytDescription: z.string().max(5000).optional(),
    ytHashtags: z.array(z.string()).optional(),
    captionWordsJson: z.array(CaptionWordSchema).optional(),
  })
  .refine(
    (data) => {
      if (data.startSec !== undefined && data.endSec !== undefined) {
        return data.endSec - data.startSec >= 5;
      }
      return true;
    },
    {
      message: 'Clip duration must be at least 5 seconds',
      path: ['endSec'],
    }
  );

export type UpdateClipRequest = z.infer<typeof UpdateClipRequestSchema>;

export const CreatePresetRequestSchema = z.object({
  name: z.string().trim().min(1).max(80),
  framingMode: FramingModeSchema.default(FramingMode.CENTER_CROP),
  cropConfigJson: SplitScreenCropConfigSchema.nullable().optional(),
  captionColor: z.string().default('&H0000FFFF'),
  captionFontSize: z.number().int().min(36).max(120).default(72),
  captionMarginV: z.number().int().min(100).max(800).default(380),
  showHookBanner: z.boolean().default(true),
  isDefault: z.boolean().default(false),
});

export type CreatePresetRequest = z.infer<typeof CreatePresetRequestSchema>;

export const UpdatePresetRequestSchema = CreatePresetRequestSchema.partial();

export type UpdatePresetRequest = z.infer<typeof UpdatePresetRequestSchema>;

export const UpdateSettingsRequestSchema = z.object({
  exportBaseDir: z.string().trim().min(1).optional(),
  defaultShortCount: z.number().int().min(10).max(15).optional(),
  defaultMinSec: z.number().int().min(15).max(45).optional(),
  defaultMaxSec: z.number().int().min(30).max(60).optional(),
  ffmpegConcurrency: z.number().int().min(1).max(8).optional(),
  keepSourceVideo: z.boolean().optional(),
});

export type UpdateSettingsRequest = z.infer<typeof UpdateSettingsRequestSchema>;

export interface DiskStorageInfo {
  driveLabel: string;
  totalBytes: number;
  freeBytes: number;
  usedBytes: number;
  freeGb: number;
  totalGb: number;
  usedPercent: number;
}

export interface HealthResponse {
  ok: boolean;
  db: boolean;
  binaries: {
    ffmpeg: boolean;
    ffprobe: boolean;
    ytdlp: boolean;
  };
  keys: {
    geminiCount: number;
    groqConfigured: boolean;
  };
  exportDirWritable: boolean;
  storage?: DiskStorageInfo;
}

export interface ShortClipDto {
  id: string;
  sourceVideoId: string;
  rank: number;
  viralityScore: number;
  reason: string | null;
  startSec: number;
  endSec: number;
  durationSec: number;
  framingMode: FramingMode;
  hookHeadline: string | null;
  ytTitle: string;
  ytDescription: string;
  ytHashtags: string[];
  captionWordsJson: CaptionWord[] | null;
  status: ClipStatus;
  errorMessage: string | null;
  outputFilePath: string | null;
  metadataFilePath: string | null;
  thumbnailPath: string | null;
  videoUrl: string | null;
  thumbnailUrl: string | null;
  uploadedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LayoutPresetDto {
  id: string;
  name: string;
  framingMode: FramingMode;
  cropConfigJson: SplitScreenCropConfig | null;
  captionColor: string;
  captionFontSize: number;
  captionMarginV: number;
  showHookBanner: boolean;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SourceVideoListItemDto {
  id: string;
  youtubeUrl: string;
  youtubeId: string;
  title: string | null;
  channelName: string | null;
  durationSec: number | null;
  thumbnailUrl: string | null;
  requestedCount: number;
  minClipSec: number;
  maxClipSec: number;
  layoutPresetId: string | null;
  layoutPreset?: LayoutPresetDto | null;
  status: VideoStatus;
  progress: number;
  errorMessage: string | null;
  exportDirPath: string | null;
  createdAt: string;
  updatedAt: string;
  totalClips: number;
  readyClips: number;
  uploadedClips: number;
  failedClips: number;
}

export interface SourceVideoDetailDto extends SourceVideoListItemDto {
  sourceFilePath: string | null;
  clips: ShortClipDto[];
}

export interface AppSettingDto {
  id: string;
  exportBaseDir: string;
  defaultShortCount: number;
  defaultMinSec: number;
  defaultMaxSec: number;
  ffmpegConcurrency: number;
  keepSourceVideo: boolean;
}
