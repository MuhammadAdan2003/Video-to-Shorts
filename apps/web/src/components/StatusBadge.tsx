import React from 'react';
import {
  CheckCircle2,
  Clock,
  Loader2,
  AlertTriangle,
  XCircle,
  UploadCloud,
} from 'lucide-react';
import type { ClipStatus, VideoStatus } from '@clip-batch/shared';

interface VideoStatusBadgeProps {
  status: VideoStatus;
  readyClips?: number;
  totalClips?: number;
  progress?: number;
}

export const VideoStatusBadge: React.FC<VideoStatusBadgeProps> = ({
  status,
  readyClips = 0,
  totalClips = 0,
  progress = 0,
}) => {
  switch (status) {
    case 'QUEUED':
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-white text-[#525252] border border-[#E8E7E3] shadow-2xs">
          <Clock className="w-3.5 h-3.5 text-[#8E8E8E]" />
          Queued
        </span>
      );
    case 'DOWNLOADING':
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[#E06348]/10 text-[#E06348] border border-[#E06348]/25">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E06348]" />
          Downloading ({progress}%)
        </span>
      );
    case 'TRANSCRIBING':
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[#E06348]/10 text-[#E06348] border border-[#E06348]/25">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E06348]" />
          Transcribing ({progress}%)
        </span>
      );
    case 'ANALYZING':
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[#E06348]/10 text-[#E06348] border border-[#E06348]/25">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E06348]" />
          Finding Moments
        </span>
      );
    case 'RENDERING':
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[#E06348]/15 text-[#E06348] border border-[#E06348]/30">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E06348]" />
          Rendering {readyClips} / {totalClips || '?'}
        </span>
      );
    case 'COMPLETED':
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#141414] text-white">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#E06348]" />
          {readyClips} / {totalClips} Shorts Ready
        </span>
      );
    case 'PARTIAL':
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[#E06348]/15 text-[#E06348] border border-[#E06348]/30">
          <AlertTriangle className="w-3.5 h-3.5 text-[#E06348]" />
          Partial ({readyClips} / {totalClips})
        </span>
      );
    case 'FAILED':
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-rose-50 text-rose-600 border border-rose-200">
          <XCircle className="w-3.5 h-3.5 text-rose-500" />
          Failed
        </span>
      );
  }
};

interface ClipStatusBadgeProps {
  status: ClipStatus;
}

export const ClipStatusBadge: React.FC<ClipStatusBadgeProps> = ({ status }) => {
  switch (status) {
    case 'PENDING':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-white/90 backdrop-blur-xs text-[#525252] border border-[#E8E7E3]">
          <Clock className="w-3 h-3 text-[#8E8E8E]" />
          Queued
        </span>
      );
    case 'RENDERING':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#E06348] text-white shadow-xs">
          <Loader2 className="w-3 h-3 animate-spin text-white" />
          Rendering
        </span>
      );
    case 'READY':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/95 backdrop-blur-xs text-[#141414] shadow-xs">
          <span className="w-1.5 h-1.5 rounded-full bg-[#E06348]" />
          Ready
        </span>
      );
    case 'UPLOADED':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#141414] text-white shadow-xs">
          <UploadCloud className="w-3 h-3 text-[#E06348]" />
          Uploaded
        </span>
      );
    case 'FAILED':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-600 text-white">
          <XCircle className="w-3 h-3 text-white" />
          Failed
        </span>
      );
  }
};
