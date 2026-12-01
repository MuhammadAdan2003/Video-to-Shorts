import React from 'react';
import { useNavigate, Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Sparkles, Loader2, PlayCircle, FolderOpen, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api.js';
import { UrlSubmitForm } from '../components/UrlSubmitForm.js';
import { VideosTable } from '../components/VideosTable.js';
import { VideoStatusBadge } from '../components/StatusBadge.js';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: videos = [] } = useQuery({
    queryKey: ['videos'],
    queryFn: api.getVideos,
    refetchInterval: (query) => {
      const list = query.state.data ?? [];
      const hasActive = list.some((v) =>
        ['QUEUED', 'DOWNLOADING', 'TRANSCRIBING', 'ANALYZING', 'RENDERING'].includes(
          v.status
        )
      );
      return hasActive ? 1500 : 5000;
    },
    placeholderData: (prev) => prev,
  });

  const { data: health } = useQuery({
    queryKey: ['health'],
    queryFn: api.getHealth,
  });

  const openFolderMutation = useMutation({
    mutationFn: api.openVideoExportFolder,
    onSuccess: (res) => {
      toast.success(`Opened local export folder: ${res.path}`);
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Could not open local export folder');
    },
  });

  const deleteVideoMutation = useMutation({
    mutationFn: (id: string) => api.deleteVideo(id, true),
    onSuccess: () => {
      toast.success('Batch and local export files deleted.');
      void queryClient.invalidateQueries({ queryKey: ['videos'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to delete batch');
    },
  });

  const handleAfterSubmitUrl = (_videoId: string) => {
    void navigate({ to: '/shorts' });
  };

  const handleOpenGallery = (videoId: string) => {
    void navigate({ to: '/videos/$videoId', params: { videoId } });
  };

  const handleDeleteVideo = (videoId: string) => {
    if (
      window.confirm(
        'Delete this batch and its exported Shorts files from disk?'
      )
    ) {
      deleteVideoMutation.mutate(videoId);
    }
  };

  const totalReadyShortsCount = videos.reduce((acc, v) => acc + v.readyClips, 0);
  const totalUploadedShortsCount = videos.reduce((acc, v) => acc + v.uploadedClips, 0);

  // Active generating video (if any)
  const activeVideo = videos.find((v) =>
    ['QUEUED', 'DOWNLOADING', 'TRANSCRIBING', 'ANALYZING', 'RENDERING'].includes(v.status)
  );

  return (
    <div className="space-y-6 w-full">
      <UrlSubmitForm
        onSuccessNavigate={handleAfterSubmitUrl}
        totalVideosCount={videos.length}
        totalReadyShortsCount={totalReadyShortsCount}
        totalUploadedShortsCount={totalUploadedShortsCount}
      />

      {/* Real-time Live Generating Progress Banner (Zero Page Reload) */}
      {activeVideo && (
        <div className="rounded-[32px] bg-white border border-[#E06348]/30 shadow-[0_12px_32px_rgba(224,99,72,0.12)] p-6 animate-fade-up">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              {activeVideo.thumbnailUrl ? (
                <img
                  src={activeVideo.thumbnailUrl}
                  alt="Thumb"
                  className="w-16 h-16 rounded-2xl object-cover border border-[#ECEAE4] shadow-sm flex-shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-[#F4F3EF] flex items-center justify-center flex-shrink-0">
                  <PlayCircle className="w-7 h-7 text-[#E06348]" />
                </div>
              )}
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#E06348] opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#E06348]" />
                  </span>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#E06348]">
                    Live Generation In Progress
                  </span>
                  <VideoStatusBadge
                    status={activeVideo.status}
                    readyClips={activeVideo.readyClips}
                    totalClips={activeVideo.totalClips || activeVideo.requestedCount}
                    progress={activeVideo.progress}
                  />
                </div>
                <h3 className="text-base font-extrabold text-[#141414] line-clamp-1">
                  {activeVideo.title || `YouTube Video (${activeVideo.youtubeId})`}
                </h3>
                <p className="text-xs text-[#7A7A7A] mt-0.5">
                  {activeVideo.status === 'DOWNLOADING' && 'Step 1/4: Downloading 1080p source stream...'}
                  {activeVideo.status === 'TRANSCRIBING' && 'Step 2/4: Groq Whisper transcribing word-level timestamps...'}
                  {activeVideo.status === 'ANALYZING' && 'Step 3/4: Gemini 2.5 Flash picking top viral hooks & tags...'}
                  {activeVideo.status === 'RENDERING' &&
                    `Step 4/4: FFmpeg fast rendering 9:16 Shorts (${activeVideo.readyClips} of ${activeVideo.totalClips || activeVideo.requestedCount} ready)...`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 self-end md:self-auto">
              <Link
                to="/shorts"
                className="px-5 py-2.5 rounded-full bg-[#E06348] hover:bg-[#d1563b] text-white text-xs font-bold inline-flex items-center gap-2 transition-all shadow-sm"
              >
                View Live Shorts
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {/* Smooth animated progress bar */}
          <div className="mt-5 space-y-1.5">
            <div className="flex justify-between items-center text-xs font-bold">
              <span className="text-[#141414]">
                Batch Progress ({activeVideo.readyClips} of {activeVideo.totalClips || activeVideo.requestedCount} Clips Ready)
              </span>
              <span className="text-[#E06348] font-extrabold text-sm">{activeVideo.progress}%</span>
            </div>
            <div className="w-full h-3 bg-[#F4F3EF] rounded-full overflow-hidden p-0.5">
              <div
                className="h-full bg-gradient-to-r from-[#E06348] to-[#FF8C66] rounded-full transition-all duration-700 ease-out"
                style={{ width: `${Math.max(4, Math.min(100, activeVideo.progress))}%` }}
              />
            </div>
          </div>
        </div>
      )}

      <VideosTable
        videos={videos}
        health={health}
        onOpenGallery={handleOpenGallery}
        onOpenFolder={(videoId) => openFolderMutation.mutate(videoId)}
        onDeleteVideo={handleDeleteVideo}
      />
    </div>
  );
};
