import React, { useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Film,
  Loader2,
  CheckCircle2,
  Clock,
  FolderOpen,
  Archive,
  Sparkles,
  Hash,
  Copy,
  Youtube,
  UploadCloud,
  FolderKanban,
  Calendar,
} from 'lucide-react';
import { toast } from 'sonner';
import type { CaptionWord, FramingMode, ShortClipDto } from '@clip-batch/shared';
import { api } from '../lib/api.js';
import { ShortCard } from '../components/ShortCard.js';
import { ClipEditDrawer } from '../components/ClipEditDrawer.js';
import { VideoStatusBadge } from '../components/StatusBadge.js';
import { Select2, type Select2Option } from '../components/Select2.js';

const ALL_SHORTS_FILTER_OPTIONS: Select2Option[] = [
  { value: 'ALL', label: 'Show All Shorts & Videos', description: 'Every ready & rendering clip', badge: 'All' },
  { value: 'READY', label: 'Ready Clips Only', description: 'Finished MP4s ready to upload', badge: 'Ready' },
  { value: 'REMAINING', label: 'Remaining / Rendering Only', description: 'Clips currently in queue', badge: 'Active' },
  { value: 'UPLOADED', label: 'Uploaded to YouTube', description: 'Clips marked as uploaded', badge: 'Done' },
];

const DATE_FILTER_OPTIONS: Select2Option[] = [
  { value: 'ALL', label: 'All Dates', description: 'Show projects from all time', badge: 'All Time' },
  { value: 'TODAY', label: 'Today', description: 'Projects generated today', badge: 'Today' },
  { value: 'YESTERDAY', label: 'Yesterday', description: 'Projects generated yesterday', badge: 'Yesterday' },
  { value: 'THIS_WEEK', label: 'Past 7 Days', description: 'Projects from past 7 days', badge: '7 Days' },
  { value: 'OLDER', label: 'Older', description: 'Projects older than 7 days', badge: 'Archive' },
];

const ALL_SHORTS_SORT_OPTIONS: Select2Option[] = [
  { value: 'VIRALITY', label: 'Sort by Virality Score (High → Low)', description: 'Best hooks first', badge: 'Top Viral' },
  { value: 'DATE_DESC', label: 'Newest Date First', description: 'Most recently generated first', badge: 'Newest' },
  { value: 'DATE_ASC', label: 'Oldest Date First', description: 'Earliest generated batches first', badge: 'Oldest' },
  { value: 'RANK', label: 'Sort by Clip Number (#1 → #15)', description: 'Batch rank order', badge: '#1..#15' },
  { value: 'TIMELINE', label: 'Sort by Video Timestamp', description: 'Chronological order', badge: '00:00' },
];

function matchesDateFilter(isoDateString: string, filter: string): boolean {
  if (filter === 'ALL') return true;
  const date = new Date(isoDateString);
  const now = new Date();

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(startOfToday.getTime() - 24 * 60 * 60 * 1000);
  const startOfWeek = new Date(startOfToday.getTime() - 7 * 24 * 60 * 60 * 1000);

  if (filter === 'TODAY') {
    return date >= startOfToday;
  }
  if (filter === 'YESTERDAY') {
    return date >= startOfYesterday && date < startOfToday;
  }
  if (filter === 'THIS_WEEK') {
    return date >= startOfWeek;
  }
  if (filter === 'OLDER') {
    return date < startOfWeek;
  }
  return true;
}

const GLOBAL_TRENDY_HASHTAGS = [
  '#Shorts',
  '#Viral',
  '#Trending',
  '#FYP',
  '#YouTubeShorts',
  '#ViralShorts',
  '#MustWatch',
  '#ExplorePage',
  '#ViralVideo',
  '#ShortsFeed',
];

export const AllShortsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [activePlayingClipId, setActivePlayingClipId] = useState<string | null>(null);
  const [editingClip, setEditingClip] = useState<ShortClipDto | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [projectFilter, setProjectFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<string>('ALL');
  const [clipFilter, setClipFilter] = useState<string>('ALL');
  const [clipSort, setClipSort] = useState<string>('VIRALITY');

  // Fetch all source videos first with smooth polling and cached placeholder
  const { data: videos = [], isLoading: isLoadingVideos } = useQuery({
    queryKey: ['videos'],
    queryFn: api.getVideos,
    refetchInterval: (query) => {
      const list = query.state.data ?? [];
      const hasActive = list.some((v) =>
        ['QUEUED', 'DOWNLOADING', 'TRANSCRIBING', 'ANALYZING', 'RENDERING'].includes(v.status)
      );
      return hasActive ? 1500 : 5000;
    },
    placeholderData: (prev) => prev,
  });

  // Fetch full details (with all clips) for every video batch with STABLE query key
  const { data: detailedVideos = [], isLoading: isLoadingDetails } = useQuery({
    queryKey: ['all-videos-details'],
    queryFn: async () => {
      const currentVideos = await api.getVideos();
      if (currentVideos.length === 0) return [];
      return Promise.all(currentVideos.map((v) => api.getVideoById(v.id)));
    },
    refetchInterval: (query) => {
      const list = query.state.data ?? [];
      const hasActive = list.some(
        (v) =>
          ['QUEUED', 'DOWNLOADING', 'TRANSCRIBING', 'ANALYZING', 'RENDERING'].includes(v.status) ||
          v.clips?.some((c) => c.status === 'PENDING' || c.status === 'RENDERING')
      );
      return hasActive ? 1500 : 5000;
    },
    placeholderData: (prev) => prev,
  });

  const openFolderMutation = useMutation({
    mutationFn: api.openVideoExportFolder,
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
          ? `Marked Clip #${updated.rank} as Uploaded!`
          : `Unmarked Clip #${updated.rank}`
      );
      void queryClient.invalidateQueries({ queryKey: ['videos'] });
      void queryClient.invalidateQueries({ queryKey: ['all-videos-details'] });
    },
  });

  const rerenderMutation = useMutation({
    mutationFn: api.rerenderClip,
    onSuccess: (clip) => {
      toast.success(`Queued Clip #${clip.rank} for re-rendering!`);
      void queryClient.invalidateQueries({ queryKey: ['videos'] });
      void queryClient.invalidateQueries({ queryKey: ['all-videos-details'] });
    },
  });

  const deleteClipMutation = useMutation({
    mutationFn: api.deleteClip,
    onSuccess: () => {
      toast.success('Clip deleted.');
      void queryClient.invalidateQueries({ queryKey: ['videos'] });
      void queryClient.invalidateQueries({ queryKey: ['all-videos-details'] });
    },
  });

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
        toast.success('Saved & queued Short for re-rendering!');
      } else {
        toast.success('Clip metadata updated!');
      }
      setEditingClip(null);
      await queryClient.invalidateQueries({ queryKey: ['videos'] });
      await queryClient.invalidateQueries({ queryKey: ['all-videos-details'] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save edits');
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Compute exact live counters: Total Videos, Remaining Videos, Total Clips, Ready Clips, Remaining Clips
  const totalVideos = videos.length;
  const completedVideos = videos.filter(
    (v) => v.status === 'COMPLETED' || v.status === 'PARTIAL'
  ).length;
  const processingVideos = videos.filter((v) =>
    ['QUEUED', 'DOWNLOADING', 'TRANSCRIBING', 'ANALYZING', 'RENDERING'].includes(
      v.status
    )
  ).length;

  const totalClipsExpected = videos.reduce(
    (acc, v) => acc + (v.totalClips || v.requestedCount),
    0
  );
  const totalClipsReady = videos.reduce((acc, v) => acc + v.readyClips, 0);
  const totalClipsUploaded = videos.reduce((acc, v) => acc + v.uploadedClips, 0);
  const totalClipsFailed = videos.reduce((acc, v) => acc + v.failedClips, 0);
  const totalClipsRemaining = Math.max(
    0,
    totalClipsExpected - totalClipsReady - totalClipsFailed
  );

  const overallProgressPct =
    totalClipsExpected > 0
      ? Math.min(100, Math.round((totalClipsReady / totalClipsExpected) * 100))
      : 0;

  // Project Category Options for Select2
  const projectSelect2Options: Select2Option[] = useMemo(() => {
    const allOpt: Select2Option = {
      value: 'ALL',
      label: `All Projects (${videos.length} Videos)`,
      description: 'Show shorts across all video projects',
      badge: 'All Batches',
    };

    const vOpts: Select2Option[] = videos.map((v) => ({
      value: v.id,
      label: v.title || `Video ${v.youtubeId}`,
      description: `${v.readyClips}/${v.totalClips || v.requestedCount} Clips Ready • ${new Date(v.createdAt).toLocaleDateString()}`,
      badge: v.status,
    }));

    return [allOpt, ...vOpts];
  }, [videos]);

  // Filtered & Sorted Video Batches by Project Category and Date
  const filteredVideos = useMemo(() => {
    return detailedVideos
      .filter((video) => {
        if (projectFilter !== 'ALL' && video.id !== projectFilter) {
          return false;
        }
        if (!matchesDateFilter(video.createdAt, dateFilter)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (clipSort === 'DATE_DESC') {
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        }
        if (clipSort === 'DATE_ASC') {
          return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        }
        return 0;
      });
  }, [detailedVideos, projectFilter, dateFilter, clipSort]);

  const handleCopyGlobalHashtags = async () => {
    try {
      await navigator.clipboard.writeText(GLOBAL_TRENDY_HASHTAGS.join(' '));
      toast.success('Copied all 10 Trendy Shorts Hashtags!');
    } catch {
      toast.error('Could not copy hashtags');
    }
  };

  if (isLoadingVideos && videos.length === 0) {
    return (
      <div className="p-16 flex flex-col items-center justify-center text-[#8E8E8E]">
        <Loader2 className="w-8 h-8 animate-spin text-[#E06348] mb-3" />
        <p className="text-sm font-bold text-[#141414]">
          Loading All Generated Shorts & Live Processing Status...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-up">
      {/* LIVE PROCESSING COMMAND CENTER: Shows Total Videos, Remaining Videos, Total Clips, Ready Clips, Remaining Clips */}
      <div className="rounded-[32px] bg-[#F4F3EF] border border-[#ECEAE4] p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <span className="px-3 py-1 rounded-full bg-[#141414] text-white text-xs font-bold inline-flex items-center gap-1.5 mb-2">
              <Sparkles className="w-3.5 h-3.5 text-[#E06348]" />
              ALL GENERATED SHORTS & LIVE PROCESSING TRACKER
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#141414]">
              All Videos & Shorts Library
            </h2>
            <p className="text-xs text-[#7A7A7A] mt-0.5">
              Live status of how many videos and Shorts are ready, how many are still remaining, and all trendy hashtags
            </p>
          </div>

          <Link
            to="/"
            className="px-5 py-3 rounded-full bg-[#E06348] hover:bg-[#d1563b] text-white text-xs font-bold inline-flex items-center gap-2 self-start shadow-[0_8px_20px_rgba(224,99,72,0.28)]"
          >
            <Youtube className="w-4 h-4" />
            + Paste Another YouTube URL
          </Link>
        </div>

        {/* 5 Big Easy-to-Understand Counter Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
          {/* 1. Total Videos & Remaining Videos */}
          <div className="bg-white rounded-[24px] p-4 border border-[#EFECE6] shadow-2xs">
            <div className="text-[11px] font-bold uppercase text-[#8E8E8E]">
              YouTube Videos
            </div>
            <div className="text-2xl font-extrabold text-[#141414] mt-1">
              {completedVideos}{' '}
              <span className="text-sm font-semibold text-[#8E8E8E]">
                / {totalVideos} Done
              </span>
            </div>
            <div className="text-xs font-semibold text-[#E06348] mt-1">
              {processingVideos} Videos Remaining
            </div>
          </div>

          {/* 2. Total Shorts Target */}
          <div className="bg-white rounded-[24px] p-4 border border-[#EFECE6] shadow-2xs">
            <div className="text-[11px] font-bold uppercase text-[#8E8E8E]">
              Total Clips Target
            </div>
            <div className="text-2xl font-extrabold text-[#141414] mt-1">
              {totalClipsExpected}
            </div>
            <div className="text-xs text-[#7A7A7A] mt-1">
              9:16 Split Screen Shorts
            </div>
          </div>

          {/* 3. Ready Shorts */}
          <div className="bg-white rounded-[24px] p-4 border border-[#EFECE6] shadow-2xs">
            <div className="text-[11px] font-bold uppercase text-[#8E8E8E] flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              Ready Clips
            </div>
            <div className="text-2xl font-extrabold text-emerald-600 mt-1">
              {totalClipsReady}
            </div>
            <div className="text-xs text-[#7A7A7A] mt-1">
              Ready to watch & upload
            </div>
          </div>

          {/* 4. Remaining / In-Progress Shorts */}
          <div className="bg-white rounded-[24px] p-4 border border-[#EFECE6] shadow-2xs">
            <div className="text-[11px] font-bold uppercase text-[#8E8E8E] flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[#E06348]" />
              Remaining In Queue
            </div>
            <div className="text-2xl font-extrabold text-[#E06348] mt-1">
              {totalClipsRemaining}
            </div>
            <div className="text-xs text-[#7A7A7A] mt-1">
              {totalClipsRemaining > 0 ? 'Currently rendering...' : 'All finished!'}
            </div>
          </div>

          {/* 5. Uploaded to YouTube */}
          <div className="bg-white rounded-[24px] p-4 border border-[#EFECE6] shadow-2xs">
            <div className="text-[11px] font-bold uppercase text-[#8E8E8E] flex items-center gap-1">
              <UploadCloud className="w-3.5 h-3.5 text-[#141414]" />
              Uploaded to YT
            </div>
            <div className="text-2xl font-extrabold text-[#141414] mt-1">
              {totalClipsUploaded}
            </div>
            <div className="text-xs text-[#7A7A7A] mt-1">
              {Math.max(0, totalClipsReady - totalClipsUploaded)} left to upload
            </div>
          </div>
        </div>

        {/* Overall Live Progress Bar */}
        <div className="bg-white rounded-[22px] p-4 border border-[#EFECE6] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
            <span className="text-[#141414] flex items-center gap-2">
              {totalClipsRemaining > 0 ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#E06348]" />
                  Live Processing: {totalClipsReady} Ready • {totalClipsRemaining} Clips Remaining out of {totalClipsExpected}
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  All {totalClipsReady} Shorts Ready!
                </>
              )}
            </span>
            <span className="text-[#E06348]">{overallProgressPct}% Complete</span>
          </div>
          <div className="w-full h-3 bg-[#F4F3EF] rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${
                totalClipsRemaining > 0 ? 'animate-shimmer-bar' : 'bg-[#141414]'
              }`}
              style={{ width: `${Math.max(4, overallProgressPct)}%` }}
            />
          </div>
        </div>

        {/* Select2 Filter & Sort Controls Row (Projects Categories & Dates) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* 1. Project Name / Category Select2 */}
          <div className="bg-white rounded-[22px] p-3.5 border border-[#EFECE6] space-y-1">
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#8E8E8E] flex items-center gap-1.5">
              <FolderKanban className="w-3.5 h-3.5 text-[#E06348]" />
              Project Name / Category
            </label>
            <Select2
              size="sm"
              searchable={true}
              value={projectFilter}
              options={projectSelect2Options}
              onChange={setProjectFilter}
            />
          </div>

          {/* 2. Date Filter Select2 */}
          <div className="bg-white rounded-[22px] p-3.5 border border-[#EFECE6] space-y-1">
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#8E8E8E] flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#E06348]" />
              Date Range Filter
            </label>
            <Select2
              size="sm"
              searchable={false}
              value={dateFilter}
              options={DATE_FILTER_OPTIONS}
              onChange={setDateFilter}
            />
          </div>

          {/* 3. Clip Status Filter Select2 */}
          <div className="bg-white rounded-[22px] p-3.5 border border-[#EFECE6] space-y-1">
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#8E8E8E] block">
              Filter Clips Status
            </label>
            <Select2
              size="sm"
              searchable={false}
              value={clipFilter}
              options={ALL_SHORTS_FILTER_OPTIONS}
              onChange={setClipFilter}
            />
          </div>

          {/* 4. Sort Order Select2 */}
          <div className="bg-white rounded-[22px] p-3.5 border border-[#EFECE6] space-y-1">
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#8E8E8E] block">
              Sort Order
            </label>
            <Select2
              size="sm"
              searchable={false}
              value={clipSort}
              options={ALL_SHORTS_SORT_OPTIONS}
              onChange={setClipSort}
            />
          </div>
        </div>

        {/* Quick Project Category Pills Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#8E8E8E] uppercase tracking-wider flex items-center gap-1.5">
              <FolderKanban className="w-3.5 h-3.5 text-[#E06348]" />
              Project Categories ({videos.length}):
            </span>
            {(projectFilter !== 'ALL' || dateFilter !== 'ALL' || clipFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setProjectFilter('ALL');
                  setDateFilter('ALL');
                  setClipFilter('ALL');
                }}
                className="text-xs font-bold text-[#E06348] hover:underline cursor-pointer"
              >
                Reset All Filters
              </button>
            )}
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            <button
              type="button"
              onClick={() => setProjectFilter('ALL')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all shrink-0 cursor-pointer ${
                projectFilter === 'ALL'
                  ? 'bg-[#141414] text-white shadow-xs'
                  : 'bg-white text-[#7A7A7A] hover:bg-[#ECEAE4] border border-[#EFECE6]'
              }`}
            >
              All Projects ({videos.length})
            </button>
            {videos.map((v) => {
              const isActive = projectFilter === v.id;
              const title = v.title || v.youtubeId;
              const shortTitle = title.length > 28 ? `${title.slice(0, 28)}...` : title;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setProjectFilter(v.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
                    isActive
                      ? 'bg-[#E06348] text-white shadow-xs'
                      : 'bg-white text-[#141414] hover:bg-[#ECEAE4] border border-[#EFECE6]'
                  }`}
                >
                  <span>{shortTitle}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                      isActive ? 'bg-white/20 text-white' : 'bg-[#F4F3EF] text-[#8E8E8E]'
                    }`}
                  >
                    {v.readyClips}/{v.totalClips || v.requestedCount}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick Date Range Category Pills Bar */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          <span className="text-xs font-bold text-[#8E8E8E] shrink-0 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5 text-[#E06348]" />
            Date Range:
          </span>
          {DATE_FILTER_OPTIONS.map((opt) => {
            const isActive = dateFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDateFilter(opt.value)}
                className={`px-3 py-1 rounded-full text-xs font-bold transition-all shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-[#141414] text-white shadow-xs'
                    : 'bg-white text-[#7A7A7A] hover:bg-[#ECEAE4] border border-[#EFECE6]'
                }`}
              >
                {opt.label.split(' (')[0]}
              </button>
            );
          })}
        </div>

        {/* Trendy Viral Hashtags Quick Copy Bar */}
        <div className="bg-white rounded-[22px] p-4 border border-[#EFECE6] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1.5">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#141414] flex items-center gap-1.5">
              <Hash className="w-4 h-4 text-[#E06348]" />
              Trending YouTube Shorts Hashtags (Auto-Included in Every Clip)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {GLOBAL_TRENDY_HASHTAGS.map((tag) => (
                <span
                  key={tag}
                  className="px-2.5 py-1 rounded-full bg-[#E06348]/12 text-[#E06348] text-xs font-bold"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopyGlobalHashtags}
            className="px-4 py-2.5 rounded-full bg-[#141414] hover:bg-[#2a2a2a] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5 text-[#E06348]" />
            Copy All Trendy Tags
          </button>
        </div>
      </div>

      {/* ALL VIDEO BATCHES & THEIR SHORTS GRID */}
      {videos.length === 0 ? (
        <div className="rounded-[32px] bg-[#F4F3EF] border border-[#ECEAE4] p-12 text-center space-y-3">
          <Film className="w-10 h-10 text-[#E06348] mx-auto" />
          <h3 className="text-base font-bold text-[#141414]">
            No Shorts Generated Yet
          </h3>
          <p className="text-xs text-[#7A7A7A] max-w-md mx-auto">
            Paste a YouTube link on the Dashboard to start generating 10–15 Facecam Split-Screen Shorts with center subtitles and trendy hashtags.
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#E06348] text-white text-xs font-bold"
          >
            Go to URL Generator
          </Link>
        </div>
      ) : isLoadingDetails && detailedVideos.length === 0 ? (
        <div className="p-12 text-center text-xs font-bold text-[#7A7A7A]">
          <Loader2 className="w-6 h-6 animate-spin text-[#E06348] mx-auto mb-2" />
          Loading all video clips...
        </div>
      ) : filteredVideos.length === 0 ? (
        <div className="rounded-[32px] bg-[#F4F3EF] border border-[#ECEAE4] p-12 text-center space-y-3">
          <FolderKanban className="w-9 h-9 text-[#E06348] mx-auto animate-float-slow" />
          <h3 className="text-base font-bold text-[#141414]">
            No Projects Match Selected Filters
          </h3>
          <p className="text-xs text-[#7A7A7A] max-w-md mx-auto">
            You are currently filtering by Project (<strong>{projectFilter === 'ALL' ? 'All' : projectSelect2Options.find((p) => p.value === projectFilter)?.label}</strong>) and Date Range (<strong>{DATE_FILTER_OPTIONS.find((d) => d.value === dateFilter)?.label}</strong>).
          </p>
          <button
            type="button"
            onClick={() => {
              setProjectFilter('ALL');
              setDateFilter('ALL');
              setClipFilter('ALL');
            }}
            className="px-5 py-2.5 rounded-full bg-[#141414] hover:bg-[#E06348] text-white text-xs font-bold transition-all cursor-pointer shadow-xs inline-flex items-center gap-2"
          >
            Reset Filters & View All
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {filteredVideos.map((video) => {
            const targetCount = video.totalClips || video.requestedCount;
            const remainingForVideo = Math.max(
              0,
              targetCount - video.readyClips - video.failedClips
            );

            const formattedDate = new Date(video.createdAt).toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            });

            return (
              <div
                key={video.id}
                className="rounded-[32px] bg-[#F4F3EF] border border-[#ECEAE4] p-6 space-y-5"
              >
                {/* Batch Section Header */}
                <div className="bg-white rounded-[24px] p-5 border border-[#EFECE6] space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <VideoStatusBadge
                          status={video.status}
                          readyClips={video.readyClips}
                          totalClips={targetCount}
                          progress={video.progress}
                        />
                        <span className="px-3 py-1 rounded-full bg-[#141414] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs">
                          <Calendar className="w-3.5 h-3.5 text-[#E06348]" />
                          {formattedDate}
                        </span>
                        <span className="px-3 py-1 rounded-full bg-[#F4F3EF] text-xs font-bold text-[#141414]">
                          Total: {targetCount} Clips
                        </span>
                        <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-xs font-bold text-emerald-700">
                          Ready: {video.readyClips}
                        </span>
                        <span className="px-3 py-1 rounded-full bg-[#E06348]/15 text-xs font-bold text-[#E06348]">
                          Remaining: {remainingForVideo}
                        </span>
                      </div>
                      <h3 className="text-lg font-extrabold text-[#141414]">
                        {video.title || `YouTube Video (${video.youtubeId})`}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openFolderMutation.mutate(video.id)}
                        className="px-4 py-2 rounded-full bg-[#F4F3EF] hover:bg-[#141414] text-[#141414] hover:text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <FolderOpen className="w-4 h-4 text-[#E06348]" />
                        Open PC Folder
                      </button>

                      {video.readyClips > 0 && (
                        <a
                          href={api.getVideoZipDownloadUrl(video.id)}
                          className="px-4 py-2 rounded-full bg-[#E06348] hover:bg-[#d1563b] text-white text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <Archive className="w-4 h-4" />
                          Download ZIP ({video.readyClips})
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Per-Video Live Progress Bar */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold text-[#7A7A7A]">
                      <span>
                        {video.status === 'DOWNLOADING' &&
                          'Step 1/4: Downloading 1080p YouTube Video...'}
                        {video.status === 'TRANSCRIBING' &&
                          'Step 2/4: Extracting Audio & Transcribing Word Timestamps...'}
                        {video.status === 'ANALYZING' &&
                          'Step 3/4: Gemini AI Finding Top 10–15 Viral Moments & Trendy Hashtags...'}
                        {video.status === 'RENDERING' &&
                          `Step 4/4: Rendering 9:16 Split-Screen Shorts (${video.readyClips} Ready, ${remainingForVideo} Remaining)...`}
                        {video.status === 'COMPLETED' &&
                          `Completed! All ${video.readyClips} Shorts Ready in PC Folder.`}
                        {video.status === 'QUEUED' && 'Queued — Starting download...'}
                        {video.status === 'FAILED' &&
                          (video.errorMessage || 'Processing failed.')}
                      </span>
                      <span className="font-bold text-[#E06348]">
                        {video.progress}%
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-[#F4F3EF] rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-500 ${
                          video.status === 'FAILED'
                            ? 'bg-rose-500'
                            : video.status === 'COMPLETED'
                            ? 'bg-[#141414]'
                            : 'bg-[#E06348]'
                        }`}
                        style={{
                          width: `${Math.max(4, Math.min(100, video.progress))}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Shorts Cards Grid for this Video */}
                {video.clips.length === 0 ? (
                  <div className="bg-white rounded-[24px] p-8 text-center border border-[#EFECE6] space-y-2">
                    <Loader2 className="w-7 h-7 animate-spin text-[#E06348] mx-auto" />
                    <p className="text-sm font-bold text-[#141414]">
                      Preparing {targetCount} Shorts for this video...
                    </p>
                    <p className="text-xs text-[#7A7A7A]">
                      As soon as AI picks the viral timestamps, all {targetCount} cards will appear right here with live rendering progress.
                    </p>
                  </div>
                ) : (() => {
                  const matchingClips = video.clips
                    .filter((c) => {
                      if (clipFilter === 'READY')
                        return c.status === 'READY' || c.status === 'UPLOADED';
                      if (clipFilter === 'REMAINING')
                        return c.status === 'PENDING' || c.status === 'RENDERING';
                      if (clipFilter === 'UPLOADED') return c.status === 'UPLOADED';
                      return true;
                    })
                    .sort((a, b) => {
                      if (clipSort === 'VIRALITY')
                        return b.viralityScore - a.viralityScore;
                      if (clipSort === 'TIMELINE') return a.startSec - b.startSec;
                      return a.rank - b.rank;
                    });

                  if (matchingClips.length === 0) {
                    return (
                      <div className="bg-white rounded-[24px] p-8 text-center border border-[#EFECE6] space-y-2.5">
                        <FolderKanban className="w-7 h-7 text-[#E06348] mx-auto opacity-80" />
                        <p className="text-sm font-bold text-[#141414]">
                          No Clips Found
                        </p>
                        <p className="text-xs text-[#7A7A7A]">
                          None of the {video.clips.length} clips in this project match the "{clipFilter}" status filter.
                        </p>
                        <button
                          type="button"
                          onClick={() => setClipFilter('ALL')}
                          className="px-4 py-1.5 rounded-full bg-[#141414] hover:bg-[#E06348] text-white text-xs font-bold transition-all cursor-pointer shadow-2xs"
                        >
                          Show All Clips in this Project
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                      {matchingClips.map((clip) => (
                        <ShortCard
                          key={clip.id}
                          clip={clip}
                          activePlayingClipId={activePlayingClipId}
                          onPlayStart={setActivePlayingClipId}
                          onOpenEditDrawer={setEditingClip}
                          onToggleUploaded={(clipId) =>
                            toggleUploadedMutation.mutate(clipId)
                          }
                          onRerender={(clipId) => rerenderMutation.mutate(clipId)}
                          onDelete={(clipId) => {
                            if (window.confirm(`Delete Clip #${clip.rank}?`)) {
                              deleteClipMutation.mutate(clipId);
                            }
                          }}
                        />
                      ))}
                    </div>
                  );
                })()}
              </div>
            );
          })}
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
