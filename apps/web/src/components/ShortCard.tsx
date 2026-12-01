import React, { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Scissors,
  CheckCircle2,
  Trash2,
  Flame,
  Clock,
  RefreshCw,
  UploadCloud,
  Hash,
  SplitSquareVertical,
} from 'lucide-react';
import { toast } from 'sonner';
import type { ShortClipDto } from '@clip-batch/shared';
import { formatSecondsToMmSs } from '../lib/api.js';
import { ClipStatusBadge } from './StatusBadge.js';

const EXTRA_TRENDY_HASHTAGS = [
  '#Shorts',
  '#Viral',
  '#Trending',
  '#FYP',
  '#YouTubeShorts',
  '#ViralShorts',
  '#MustWatch',
];

interface ShortCardProps {
  clip: ShortClipDto;
  activePlayingClipId: string | null;
  onPlayStart: (clipId: string) => void;
  onOpenEditDrawer: (clip: ShortClipDto) => void;
  onToggleUploaded: (clipId: string) => void;
  onRerender: (clipId: string) => void;
  onDelete: (clipId: string) => void;
}

export const ShortCard: React.FC<ShortCardProps> = ({
  clip,
  activePlayingClipId,
  onPlayStart,
  onOpenEditDrawer,
  onToggleUploaded,
  onRerender,
  onDelete,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Merge clip's AI hashtags with trending Shorts hashtags so every card has rich trendy tags
  const mergedHashtags = Array.from(
    new Set([
      ...clip.ytHashtags.map((t) => (t.startsWith('#') ? t : `#${t}`)),
      ...EXTRA_TRENDY_HASHTAGS,
    ])
  ).slice(0, 10);

  // Exclusive playback: pause this video if another ShortCard starts playing
  useEffect(() => {
    if (activePlayingClipId && activePlayingClipId !== clip.id) {
      if (videoRef.current && !videoRef.current.paused) {
        videoRef.current.pause();
      }
    }
  }, [activePlayingClipId, clip.id]);

  const [copiedState, setCopiedState] = useState<'title' | 'tags' | 'all' | null>(null);
  const [isRerenderingClick, setIsRerenderingClick] = useState(false);

  const triggerCopiedFeedback = (type: 'title' | 'tags' | 'all') => {
    setCopiedState(type);
    setTimeout(() => setCopiedState(null), 1600);
  };

  const handleCopyTitle = async () => {
    try {
      await navigator.clipboard.writeText(clip.ytTitle);
      triggerCopiedFeedback('title');
      toast.success(`Copied Short #${clip.rank} Title!`);
    } catch {
      toast.error('Failed to copy title');
    }
  };

  const handleCopyTrendyTags = async () => {
    const tagsString = mergedHashtags.join(' ');
    try {
      await navigator.clipboard.writeText(tagsString);
      triggerCopiedFeedback('tags');
      toast.success(`Copied ${mergedHashtags.length} Trendy Hashtags!`);
    } catch {
      toast.error('Failed to copy hashtags');
    }
  };

  const handleCopyAllSeo = async () => {
    const tagsString = mergedHashtags.join(' ');
    const fullText = `${clip.ytTitle}\n\n${clip.ytDescription}\n\n${tagsString}`.trim();
    try {
      await navigator.clipboard.writeText(fullText);
      triggerCopiedFeedback('all');
      toast.success(`Copied Title + Description + Trendy Hashtags!`);
    } catch {
      toast.error('Failed to copy metadata');
    }
  };

  return (
    <div className="rounded-[28px] bg-[#F4F3EF] border border-[#ECEAE4] p-3.5 flex flex-col shadow-2xs hover:border-[#DCD9D0] transition-all">
      {/* 9:16 Vertical Video Container */}
      <div className="relative aspect-[9/16] w-full rounded-[22px] bg-[#141414] overflow-hidden shadow-xs">
        {clip.videoUrl && (clip.status === 'READY' || clip.status === 'UPLOADED') ? (
          <video
            ref={videoRef}
            src={clip.videoUrl}
            poster={clip.thumbnailUrl ?? undefined}
            controls
            playsInline
            preload="metadata"
            onPlay={() => onPlayStart(clip.id)}
            className="w-full h-full object-contain bg-black"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-[#FAF9F6] border border-[#EFECE6] rounded-[22px]">
            {clip.status === 'FAILED' ? (
              <>
                <p className="text-xs font-bold text-rose-600 mb-1">Render Failed</p>
                <p className="text-[11px] text-[#8E8E8E] line-clamp-3 mb-3">
                  {clip.errorMessage || 'FFmpeg exited with an error.'}
                </p>
                <button
                  type="button"
                  onClick={() => onRerender(clip.id)}
                  className="px-3.5 py-1.5 rounded-full bg-[#141414] hover:bg-[#2a2a2a] text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry Render
                </button>
              </>
            ) : (
              <>
                <div className="w-9 h-9 rounded-full border-3 border-[#E06348] border-t-transparent animate-spin mb-3" />
                <p className="text-xs font-bold text-[#141414]">
                  {clip.status === 'RENDERING'
                    ? 'Rendering 9:16 Split Screen...'
                    : 'Waiting in Render Queue...'}
                </p>
                <p className="text-[11px] text-[#8E8E8E] mt-1">
                  2 Screens Up & Down + Center Subtitles
                </p>
              </>
            )}
          </div>
        )}

        {/* Top overlay badges */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
          <div className="flex items-center gap-1.5">
            <span className="px-2.5 py-0.5 rounded-full bg-[#141414] text-xs font-bold text-white shadow-xs">
              Clip #{clip.rank}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E06348] text-[11px] font-bold text-white shadow-xs">
              <Flame className="w-3 h-3" />
              {clip.viralityScore}% Viral
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/95 backdrop-blur-xs text-[11px] font-bold text-[#141414] shadow-xs">
              <Clock className="w-3 h-3 text-[#E06348]" />
              {formatSecondsToMmSs(clip.durationSec)}
            </span>
            <ClipStatusBadge status={clip.status} />
          </div>
        </div>
      </div>

      {/* Card Body: Title, Description, Always-Visible Trendy Hashtags & 1-Click Actions */}
      <div className="pt-3.5 px-1 flex-1 flex flex-col justify-between space-y-3">
        <div className="space-y-2.5 bg-white rounded-[20px] p-3.5 border border-[#EFECE6]">
          {/* Source timestamp & Split-Screen badge */}
          <div className="flex items-center justify-between text-[11px] text-[#8E8E8E]">
            <span>
              Time: {formatSecondsToMmSs(clip.startSec)} – {formatSecondsToMmSs(clip.endSec)}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#F4F3EF] text-[#141414] font-semibold inline-flex items-center gap-1">
              <SplitSquareVertical className="w-3 h-3 text-[#E06348]" />
              Up/Down + Center Subs
            </span>
          </div>

          {/* YouTube Short Title */}
          <h4
            className="text-sm font-bold text-[#141414] line-clamp-2 leading-snug"
            title={clip.ytTitle}
          >
            {clip.ytTitle}
          </h4>

          {/* Short Description preview */}
          <p className="text-xs text-[#5C5C5C] line-clamp-2">
            {clip.ytDescription}
          </p>

          {/* Always-Visible Trendy Hashtags Box */}
          <div className="p-2.5 rounded-2xl bg-[#FAF9F6] border border-[#EAE8E3] space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#8E8E8E] inline-flex items-center gap-1">
                <Hash className="w-3 h-3 text-[#E06348]" />
                Trendy Hashtags
              </span>
              <button
                type="button"
                onClick={handleCopyTrendyTags}
                className="btn-tactile px-2 py-0.5 rounded-full bg-[#E06348]/15 text-[10px] font-bold text-[#E06348] hover:bg-[#E06348] hover:text-white cursor-pointer"
              >
                {copiedState === 'tags' ? '✓ Copied!' : 'Copy Tags'}
              </button>
            </div>
            <div className="flex flex-wrap gap-1">
              {mergedHashtags.map((tag, i) => (
                <span
                  key={i}
                  className="px-2 py-0.5 rounded-full bg-[#E06348]/12 text-[#E06348] font-bold text-[10px]"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          {/* 1-Click Copy SEO Row with animated checkmark feedback */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCopyTitle}
              className={`btn-tactile px-3 py-2 rounded-full border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                copiedState === 'title'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white hover:bg-[#141414] text-[#141414] hover:text-white border-[#E6E4DF]'
              }`}
            >
              {copiedState === 'title' ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Copied Title!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#E06348]" />
                  Copy Title
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleCopyAllSeo}
              className={`btn-tactile px-3 py-2 rounded-full border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                copiedState === 'all'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white hover:bg-[#141414] text-[#141414] hover:text-white border-[#E6E4DF]'
              }`}
            >
              {copiedState === 'all' ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Copied All!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#E06348]" />
                  Copy All + Tags
                </>
              )}
            </button>
          </div>

          {/* Primary Action Row: Edit/Trim, Re-render, Download MP4, Mark Uploaded, Delete */}
          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => onOpenEditDrawer(clip)}
              className="btn-tactile flex-1 px-3 py-2 rounded-full bg-[#141414] hover:bg-[#2a2a2a] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Scissors className="w-3.5 h-3.5 text-[#E06348]" />
              Trim / Edit
            </button>

            <button
              type="button"
              onClick={() => {
                setIsRerenderingClick(true);
                onRerender(clip.id);
                setTimeout(() => setIsRerenderingClick(false), 1200);
              }}
              title="Re-render this Short"
              className="btn-tactile w-8 h-8 rounded-full bg-white hover:bg-[#141414] text-[#141414] hover:text-white border border-[#E6E4DF] flex items-center justify-center cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  isRerenderingClick || clip.status === 'RENDERING'
                    ? 'animate-spin text-[#E06348]'
                    : ''
                }`}
              />
            </button>

            {clip.videoUrl && (
              <a
                href={clip.videoUrl}
                download
                title="Download MP4"
                className="w-8 h-8 rounded-full bg-white hover:bg-[#141414] text-[#141414] hover:text-white border border-[#E6E4DF] flex items-center justify-center transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
              </a>
            )}

            <button
              type="button"
              onClick={() => onToggleUploaded(clip.id)}
              title={
                clip.status === 'UPLOADED'
                  ? 'Uploaded to YouTube (click to unmark)'
                  : 'Mark as Uploaded to YouTube'
              }
              className={`px-3 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                clip.status === 'UPLOADED'
                  ? 'bg-[#E06348] text-white'
                  : 'bg-white hover:bg-[#E06348] text-[#141414] hover:text-white border border-[#E6E4DF]'
              }`}
            >
              {clip.status === 'UPLOADED' ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Done
                </>
              ) : (
                <>
                  <UploadCloud className="w-3.5 h-3.5" />
                  Uploaded
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onDelete(clip.id)}
              title="Delete clip"
              className="w-8 h-8 rounded-full bg-white hover:bg-rose-50 text-[#8E8E8E] hover:text-rose-600 border border-[#E6E4DF] flex items-center justify-center transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
