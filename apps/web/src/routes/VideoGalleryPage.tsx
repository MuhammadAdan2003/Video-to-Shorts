import React, { useMemo, useState } from 'react';
import { Link, useParams } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  FolderOpen,
  Copy,
  Archive,
  ArrowUpDown,
  Filter,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import type { FramingMode, ShortClipDto, CaptionWord } from '@clip-batch/shared';
import { api } from '../lib/api.js';
import { ShortCard } from '../components/ShortCard.js';
import { ClipEditDrawer } from '../components/ClipEditDrawer.js';
import { VideoStatusBadge } from '../components/StatusBadge.js';
import { Select2, type Select2Option } from '../components/Select2.js';
import {
  PipelineGaugeWidget,
} from '../components/BentoWidgets.js';

const GALLERY_SORT_OPTIONS: Select2Option[] = [
  {
    value: 'VIRALITY',
    label: 'Virality Score (High → Low)',
    description: 'Best viral hooks first',
    badge: 'Top Viral',
  },
  {
    value: 'TIMELINE',
    label: 'Timeline Order (Start Time)',
    description: 'Chronological order in video',
    badge: '00:00 → End',
  },
];

type FilterTab = 'ALL' | 'READY' | 'UPLOADED' | 'FAILED';
type SortMode = 'VIRALITY' | 'TIMELINE';

export const VideoGalleryPage: React.FC = () => {
  const { videoId } = useParams({ strict: false }) as { videoId: string };
  const queryClient = useQueryClient();

  const [filterTab, setFilterTab] = useState<FilterTab>('ALL');
  const [sortMode, setSortMode] = useState<SortMode>('VIRALITY');
  const [activePlayingClipId, setActivePlayingClipId] = useState<string | null>(null);
  const [editingClip, setEditingClip] = useState<ShortClipDto | null>(null);

  const { data: health } = useQuery({
    queryKey: ['health'],
    queryFn: api.getHealth,
  });

  const { data: video, isLoading, error } = useQuery({
    queryKey: ['video', videoId],
    queryFn: () => api.getVideoById(videoId),
    refetchInterval: (query) => {
      const v = query.state.data;
      if (!v) return false;
      const hasActiveVideo = [
        'QUEUED',
        'DOWNLOADING',
        'TRANSCRIBING',
        'ANALYZING',
        'RENDERING',
      ].includes(v.status);
      const hasActiveClips = v.clips.some(
        (c) => c.status === 'PENDING' || c.status === 'RENDERING'
      );
      return hasActiveVideo || hasActiveClips ? 1500 : 5000;
    },
    placeholderData: (prev) => prev,
  });

  const openFolderMutation = useMutation({
    mutationFn: () => api.openVideoExportFolder(videoId),
    onSuccess: (res) => {
      toast.success(`Opened folder: ${res.path}`);
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Could not open local folder');
    },
  });

  const toggleUploadedMutation = useMutation({
    mutationFn: api.toggleClipUploaded,
    onSuccess: (updated) => {
      toast.success(
        updated.status === 'UPLOADED'
          ? `Marked Short #${updated.rank} as Uploaded!`
          : `Unmarked Short #${updated.rank}`
      );
      void queryClient.invalidateQueries({ queryKey: ['video', videoId] });
      void queryClient.invalidateQueries({ queryKey: ['videos'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to update clip status');
    },
  });

  const rerenderMutation = useMutation({
    mutationFn: api.rerenderClip,
    onSuccess: (clip) => {
      toast.success(`Queued Short #${clip.rank} for re-rendering!`);
      void queryClient.invalidateQueries({ queryKey: ['video', videoId] });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to enqueue re-render');
    },
  });

  const deleteClipMutation = useMutation({
    mutationFn: api.deleteClip,
    onSuccess: () => {
      toast.success('Short clip deleted.');
      void queryClient.invalidateQueries({ queryKey: ['video', videoId] });
      void queryClient.invalidateQueries({ queryKey: ['videos'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to delete clip');
    },
  });

  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const handleSaveAndRerender = async (
    clipId: string,
    payload: {
      startSec: number;
      endSec: number;
      framingMode: FramingMode;
      hookHeadline: string | null;
      ytTitle: string;
      ytDescription: string;
      ytHashtags: string[];
      captionWordsJson?: CaptionWord[];
    },
    shouldRerender: boolean
  ) => {
    setIsSavingEdit(true);
    try {
      await api.updateClip(clipId, payload);
      if (shouldRerender) {
        await api.rerenderClip(clipId);
        toast.success('Changes saved & Short queued for re-rendering!');
      } else {
        toast.success('Clip metadata updated!');
      }
      setEditingClip(null);
      await queryClient.invalidateQueries({ queryKey: ['video', videoId] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save clip edits');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const filteredAndSortedClips = useMemo(() => {
    if (!video) return [];
    let list = [...video.clips];

    if (filterTab === 'READY') {
      list = list.filter((c) => c.status === 'READY' || c.status === 'UPLOADED');
    } else if (filterTab === 'UPLOADED') {
      list = list.filter((c) => c.status === 'UPLOADED');
    } else if (filterTab === 'FAILED') {
      list = list.filter((c) => c.status === 'FAILED');
    }

    if (sortMode === 'VIRALITY') {
      list.sort((a, b) => b.viralityScore - a.viralityScore || a.rank - b.rank);
    } else {
      list.sort((a, b) => a.startSec - b.startSec);
    }

    return list;
  }, [video, filterTab, sortMode]);

  const handleCopyFolderPath = async () => {
    if (!video?.exportDirPath) return;
    try {
      await navigator.clipboard.writeText(video.exportDirPath);
      toast.success('Copied export folder path to clipboard!');
    } catch {
      toast.error('Could not copy folder path');
    }
  };

  if (isLoading) {
    return (
      <div className="p-16 flex flex-col items-center justify-center text-[#8E8E8E]">
        <Loader2 className="w-8 h-8 animate-spin text-[#E06348] mb-3" />
        <p className="text-sm font-semibold text-[#141414]">Loading Shorts Gallery...</p>
      </div>
    );
  }

  if (error || !video) {
    return (
      <div className="p-12 rounded-[32px] bg-[#F4F3EF] border border-[#ECEAE4] text-center space-y-3">
        <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
        <p className="text-sm font-bold text-[#141414]">
          {error instanceof Error ? error.message : 'Source video not found'}
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E06348] hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Dashboard
        </Link>
      </div>
    );
  }

  const totalTarget = video.totalClips || video.requestedCount;

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Top Bento Summary Header Bar + Animated Widgets Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-[32px] bg-[#F4F3EF] border border-[#ECEAE4] bento-card-hover p-5 sm:px-7 flex flex-col justify-between gap-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2.5">
                <Link
                  to="/"
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-[#E6E4DF] text-xs font-semibold text-[#141414] hover:bg-[#141414] hover:text-white transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back
                </Link>
                <VideoStatusBadge
                  status={video.status}
                  readyClips={video.readyClips}
                  totalClips={totalTarget}
                  progress={video.progress}
                />
              </div>

              <h2 className="text-lg font-bold text-[#141414] truncate">
                {video.title || `YouTube Video (${video.youtubeId})`}
              </h2>
            </div>

            {/* Local Export Folder Actions & ZIP Download */}
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {video.exportDirPath && (
                <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white border border-[#E6E4DF] text-xs text-[#141414]">
                  <span className="font-mono text-[11px] text-[#7A7A7A] max-w-[180px] truncate">
                    exports/{video.exportDirPath}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyFolderPath}
                    title="Copy export folder path"
                    className="text-[#8E8E8E] hover:text-[#E06348] cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => openFolderMutation.mutate()}
                className="px-4 py-2 rounded-full bg-white hover:bg-[#141414] text-[#141414] hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 border border-[#E6E4DF] transition-colors cursor-pointer"
              >
                <FolderOpen className="w-4 h-4 text-[#E06348]" />
                Open Folder
              </button>

              {video.readyClips > 0 && (
                <a
                  href={api.getVideoZipDownloadUrl(video.id)}
                  className="px-4 py-2 rounded-full bg-[#E06348] hover:bg-[#d1563b] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-[0_8px_20px_rgba(224,99,72,0.28)]"
                >
                  <Archive className="w-4 h-4" />
                  Download ZIP ({video.readyClips})
                </a>
              )}
            </div>
          </div>

          {/* Live Progress Bar */}
          <div className="space-y-1.5 bg-white rounded-2xl p-4 border border-[#EFECE6]">
            <div className="flex items-center justify-between text-xs font-semibold text-[#5C5C5C]">
              <span>
                {video.readyClips} / {totalTarget} Shorts Ready • {video.uploadedClips} Uploaded
              </span>
              <span className="text-[#E06348]">{video.progress}%</span>
            </div>
            <div className="w-full h-2.5 bg-[#F4F3EF] rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${
                  video.status === 'FAILED'
                    ? 'bg-rose-500'
                    : video.status === 'COMPLETED'
                    ? 'bg-[#141414]'
                    : 'animate-shimmer-bar'
                }`}
                style={{ width: `${Math.max(3, Math.min(100, video.progress))}%` }}
              />
            </div>
            {video.errorMessage && (
              <p className="text-xs text-rose-600 pt-1">{video.errorMessage}</p>
            )}
          </div>
        </div>

        <div className="lg:col-span-5">
          <PipelineGaugeWidget
            storage={health?.storage}
            isHealthy={Boolean(health?.ok)}
          />
        </div>
      </div>

      {/* Filter Tabs & Sort Dropdown Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1.5 rounded-full bg-[#F4F3EF] border border-[#ECEAE4]">
          <Filter className="w-3.5 h-3.5 text-[#8E8E8E] ml-2.5 mr-1" />
          {(
            [
              { id: 'ALL', label: `All (${video.clips.length})` },
              { id: 'READY', label: `Ready (${video.readyClips})` },
              { id: 'UPLOADED', label: `Uploaded (${video.uploadedClips})` },
              { id: 'FAILED', label: `Failed (${video.failedClips})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTab(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                filterTab === tab.id
                  ? 'bg-[#141414] text-white shadow-xs'
                  : 'text-[#5C5C5C] hover:text-[#141414]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5 min-w-[260px]">
          <ArrowUpDown className="w-3.5 h-3.5 text-[#8E8E8E] shrink-0" />
          <span className="text-xs font-semibold text-[#5C5C5C] shrink-0">Sort by:</span>
          <Select2
            size="sm"
            searchable={false}
            className="flex-1"
            value={sortMode}
            options={GALLERY_SORT_OPTIONS}
            onChange={(val) => setSortMode(val as SortMode)}
          />
        </div>
      </div>

      {/* Responsive 9:16 Grid */}
      {filteredAndSortedClips.length === 0 ? (
        <div className="p-12 rounded-[32px] bg-[#F4F3EF] border border-[#ECEAE4] text-center space-y-3">
          <FolderOpen className="w-8 h-8 text-[#E06348] mx-auto opacity-80" />
          <p className="text-sm font-bold text-[#141414]">
            {video.clips.length === 0
              ? 'Pipeline is preparing and analyzing your video...'
              : 'No Data Found'}
          </p>
          <p className="text-xs text-[#8E8E8E] max-w-sm mx-auto">
            {video.clips.length === 0
              ? 'As soon as Gemini selects the top 10–15 viral moments, your 9:16 cards will appear here.'
              : `No Shorts match the "${filterTab}" filter tab in this video project.`}
          </p>
          {video.clips.length > 0 && filterTab !== 'ALL' && (
            <button
              type="button"
              onClick={() => setFilterTab('ALL')}
              className="mt-2 px-5 py-2 rounded-full bg-[#141414] hover:bg-[#E06348] text-white text-xs font-bold transition-all cursor-pointer shadow-2xs"
            >
              Reset Filter & Show All ({video.clips.length})
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filteredAndSortedClips.map((clip) => (
            <ShortCard
              key={clip.id}
              clip={clip}
              activePlayingClipId={activePlayingClipId}
              onPlayStart={setActivePlayingClipId}
              onOpenEditDrawer={setEditingClip}
              onToggleUploaded={(clipId) => toggleUploadedMutation.mutate(clipId)}
              onRerender={(clipId) => rerenderMutation.mutate(clipId)}
              onDelete={(clipId) => {
                if (window.confirm(`Delete Short #${clip.rank}?`)) {
                  deleteClipMutation.mutate(clipId);
                }
              }}
            />
          ))}
        </div>
      )}

      {/* Slide-Over Edit & Trim Drawer */}
      <ClipEditDrawer
        clip={editingClip}
        onClose={() => setEditingClip(null)}
        onSaveAndRerender={handleSaveAndRerender}
        isSaving={isSavingEdit}
      />
    </div>
  );
};
