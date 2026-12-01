import React from 'react';
import { Link } from '@tanstack/react-router';
import {
  X,
  LayoutDashboard,
  Film,
  Settings,
  Youtube,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  FolderOpen,
} from 'lucide-react';
import type { HealthResponse, SourceVideoListItemDto } from '@clip-batch/shared';

interface HamburgerDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentPath: string;
  health?: HealthResponse;
  recentVideos: SourceVideoListItemDto[];
  onSelectVideo: (videoId: string) => void;
}

export const HamburgerDrawer: React.FC<HamburgerDrawerProps> = ({
  isOpen,
  onClose,
  currentPath,
  health,
  recentVideos,
  onSelectVideo,
}) => {
  if (!isOpen) return null;

  const navLinks = [
    {
      to: '/',
      title: '1. Paste URL (Dashboard)',
      subtitle: 'Paste a YouTube link to create 10–15 Shorts',
      icon: LayoutDashboard,
      active: currentPath === '/',
    },
    {
      to: '/shorts',
      title: '2. All Generated Shorts & Live Progress',
      subtitle: 'See ready clips, remaining clips & trendy hashtags',
      icon: Film,
      active: currentPath.startsWith('/shorts') || currentPath.startsWith('/videos'),
    },
    {
      to: '/settings',
      title: '3. PC Storage & System Settings',
      subtitle: 'Check free disk space, export folder & API keys',
      icon: Settings,
      active: currentPath.startsWith('/settings'),
    },
  ];

  const isHealthy =
    health?.ok &&
    health?.binaries.ffmpeg &&
    health?.binaries.ffprobe &&
    health?.binaries.ytdlp;

  return (
    <div className="fixed inset-0 z-50 flex bg-black/35 backdrop-blur-xs animate-fade-up">
      {/* Backdrop click to close */}
      <div className="fixed inset-0" onClick={onClose} />

      {/* Slide-out Navigation Panel */}
      <div className="relative z-10 w-full max-w-sm bg-[#FAF9F6] h-full border-r border-[#EAE8E3] shadow-2xl flex flex-col justify-between p-6 overflow-y-auto">
        <div className="space-y-6">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[#141414] text-white flex items-center justify-center font-bold text-sm">
                N°
              </div>
              <div>
                <div className="text-base font-bold text-[#141414] leading-tight">
                  ClipBatch Studio
                </div>
                <div className="text-xs text-[#8E8E8E]">
                  Quick Navigation Menu
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-white border border-[#E6E4DF] flex items-center justify-center text-[#141414] hover:bg-[#141414] hover:text-white transition-colors cursor-pointer"
              title="Close Menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Primary Navigation Cards */}
          <div className="space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#8E8E8E] px-1">
              Studio Screens
            </div>
            {navLinks.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={onClose}
                  className={`p-3.5 rounded-[22px] border flex items-center justify-between transition-all ${item.active
                      ? 'bg-[#141414] text-white border-[#141414] shadow-md'
                      : 'bg-white text-[#141414] border-[#ECEAE4] hover:border-[#E06348]'
                    }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center ${item.active
                          ? 'bg-[#E06348] text-white'
                          : 'bg-[#F4F3EF] text-[#141414]'
                        }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold">{item.title}</div>
                      <div
                        className={`text-[11px] ${item.active ? 'text-white/75' : 'text-[#8E8E8E]'
                          }`}
                      >
                        {item.subtitle}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </Link>
              );
            })}
          </div>

          {/* How ClipBatch Works — Easy 3-Step Visual Guide */}
          <div className="p-4 rounded-[24px] bg-[#F4F3EF] border border-[#ECEAE4] space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#141414]">
              <Sparkles className="w-4 h-4 text-[#E06348]" />
              How ClipBatch Works (3 Easy Steps)
            </div>
            <ol className="space-y-2 text-xs text-[#5C5C5C]">
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-[#141414] text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  <strong>Paste YouTube URL:</strong> Choose 10–15 Shorts & framing preset.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-[#E06348] text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span>
                  <strong>AI Finds & Renders:</strong> Groq transcribes & Gemini picks viral hooks with burned-in captions.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-white border border-[#DCDAD3] text-[#141414] text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <span>
                  <strong>Open Folder & Upload:</strong> Copy titles/tags in 1 click or open the local MP4 folder.
                </span>
              </li>
            </ol>
          </div>

          {/* Recent Batches Quick Jump */}
          {recentVideos.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#8E8E8E] px-1">
                Recent Shorts Batches ({recentVideos.length})
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {recentVideos.slice(0, 5).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      onSelectVideo(v.id);
                      onClose();
                    }}
                    className="w-full p-2.5 rounded-2xl bg-white hover:bg-[#F4F3EF] border border-[#ECEAE4] flex items-center justify-between text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Youtube className="w-4 h-4 text-[#E06348] shrink-0" />
                      <div className="truncate">
                        <div className="text-xs font-bold text-[#141414] truncate">
                          {v.title || v.youtubeId}
                        </div>
                        <div className="text-[10px] text-[#8E8E8E]">
                          {v.readyClips}/{v.totalClips || v.requestedCount} Shorts Ready
                        </div>
                      </div>
                    </div>
                    <FolderOpen className="w-3.5 h-3.5 text-[#8E8E8E] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bottom System Health Pill */}
        <Link
          to="/settings"
          onClick={onClose}
          className="p-4 rounded-[22px] bg-white border border-[#ECEAE4] hover:border-[#E06348] flex items-center justify-between transition-colors mt-6"
        >
          <div className="flex items-center gap-2.5">
            {isHealthy ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-[#E06348]" />
            )}
            <div>
              <div className="text-xs font-bold text-[#141414]">
                {isHealthy ? 'All Pipeline Tools Ready' : 'Pipeline Setup Needed'}
              </div>
              <div className="text-[10px] text-[#8E8E8E]">
                Click to view DB, FFmpeg & API keys
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#8E8E8E]" />
        </Link>
      </div>
    </div>
  );
};
