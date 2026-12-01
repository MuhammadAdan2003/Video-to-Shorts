export const FramingMode = {
  CENTER_CROP: 'CENTER_CROP',
  SPLIT_SCREEN: 'SPLIT_SCREEN',
  BLUR_FIT: 'BLUR_FIT',
} as const;

export type FramingMode = (typeof FramingMode)[keyof typeof FramingMode];

export const VideoStatus = {
  QUEUED: 'QUEUED',
  DOWNLOADING: 'DOWNLOADING',
  TRANSCRIBING: 'TRANSCRIBING',
  ANALYZING: 'ANALYZING',
  RENDERING: 'RENDERING',
  COMPLETED: 'COMPLETED',
  PARTIAL: 'PARTIAL',
  FAILED: 'FAILED',
} as const;

export type VideoStatus = (typeof VideoStatus)[keyof typeof VideoStatus];

export const ClipStatus = {
  PENDING: 'PENDING',
  RENDERING: 'RENDERING',
  READY: 'READY',
  UPLOADED: 'UPLOADED',
  FAILED: 'FAILED',
} as const;

export type ClipStatus = (typeof ClipStatus)[keyof typeof ClipStatus];
