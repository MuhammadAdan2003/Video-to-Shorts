import React from 'react';
import { Link } from '@tanstack/react-router';
import {
  HardDrive,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  UserSquare2,
  SplitSquareVertical,
  Maximize2,
  FolderOpen,
} from 'lucide-react';
import { FramingMode, type DiskStorageInfo, type HealthResponse } from '@clip-batch/shared';

/**
 * 1. Real PC Storage & Free Disk Space Widget
 * Shows the user's exact PC Drive (e.g. C:), Free GB available, Total GB, and how many Shorts can fit.
 */
export const PcStorageWidget: React.FC<{
  storage?: DiskStorageInfo;
  isHealthy?: boolean;
}> = ({ storage, isHealthy }) => {
  const freeGb = storage?.freeGb ?? 0;
  const totalGb = storage?.totalGb ?? 0;
  const usedPercent = storage?.usedPercent ?? 0;
  const driveLabel = storage?.driveLabel ?? 'C:';

  // Estimate: 1 Short MP4 (~15 MB) -> ~65 Shorts per GB
  const estimatedShortsCapacity = Math.max(0, Math.floor(freeGb * 65));

  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const freePercent = Math.max(5, 100 - usedPercent);
  const strokeDashoffset = circumference - (freePercent / 100) * circumference;

  return (
    <div className="rounded-[32px] bg-[#F4F3EF] border border-[#ECEAE4] p-6 bento-card-hover flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-full bg-white shadow-2xs flex items-center justify-center text-[#141414]">
            <HardDrive className="w-5 h-5 text-[#E06348]" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#141414]">
              Your PC Storage ({driveLabel})
            </h3>
            <p className="text-xs text-[#7A7A7A]">
              Live local disk space for Shorts
            </p>
          </div>
        </div>

        <span className="px-3 py-1 rounded-full bg-white border border-[#E6E4DF] text-xs font-bold text-[#141414]">
          {100 - usedPercent}% Free
        </span>
      </div>

      {/* Main Free Space Highlight Box + Circular Ring */}
      <div className="bg-white rounded-[24px] p-4 border border-[#EFECE6] flex items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#8E8E8E]">
            Free Space Available
          </span>
          <div className="text-2xl sm:text-3xl font-extrabold text-[#141414]">
            <span className="text-[#E06348]">{freeGb}</span> GB{' '}
            <span className="text-xs font-semibold text-[#8E8E8E]">
              / {totalGb} GB
            </span>
          </div>
          <p className="text-xs text-[#5C5C5C]">
            Can store ~<strong className="text-[#141414]">{estimatedShortsCapacity.toLocaleString()}</strong> more Shorts
          </p>
        </div>

        {/* Dark Circular Free Storage Gauge */}
        <div className="w-20 h-20 rounded-full bg-[#141414] text-white flex items-center justify-center relative shrink-0 shadow-md">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 96 96">
            <circle
              cx="48"
              cy="48"
              r={radius}
              fill="transparent"
              stroke="#2C2C2C"
              strokeWidth="7"
            />
            <circle
              cx="48"
              cy="48"
              r={radius}
              fill="transparent"
              stroke="#E06348"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-1000 ease-out"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-xs font-extrabold">{usedPercent}%</span>
            <span className="text-[9px] text-[#A0A0A0]">Used</span>
          </div>
        </div>
      </div>

      {/* Bottom Linear Bar & System Readiness */}
      <div className="space-y-2">
        <div className="w-full h-2.5 bg-white rounded-full overflow-hidden border border-[#E6E4DF]">
          <div
            className="h-full bg-[#E06348] transition-all duration-700"
            style={{ width: `${Math.min(100, Math.max(4, usedPercent))}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-xs text-[#7A7A7A]">
          <span>Used: {(totalGb - freeGb).toFixed(1)} GB</span>
          <Link
            to="/settings"
            className="font-bold text-[#141414] hover:text-[#E06348] inline-flex items-center gap-1"
          >
            {isHealthy ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                System Ready
              </>
            ) : (
              <>
                <AlertTriangle className="w-3.5 h-3.5 text-[#E06348]" />
                Check Setup
              </>
            )}
          </Link>
        </div>
      </div>
    </div>
  );
};

/**
 * 2. Visual Phone Screen Preview Selector for the 3 Framing Modes
 * Shows a clear mini mobile phone diagram so the user immediately sees:
 * - Facecam Split-Screen: 2 screens UP and DOWN + Subtitles right in the CENTER!
 * - Normal Single Screen: 1 full vertical screen + Subtitles at the bottom.
 * - Full Frame Blurred: Full horizontal video + Subtitles below.
 */
export const PhoneLayoutVisualSelector: React.FC<{
  selectedMode: FramingMode;
  onSelectMode: (mode: FramingMode) => void;
}> = ({ selectedMode, onSelectMode }) => {
  const modes = [
    {
      mode: FramingMode.SPLIT_SCREEN,
      title: 'Facecam Split (Up & Down)',
      subtitle: 'Top Facecam + Bottom Video • Subtitles in Center',
      badge: 'Best for Facecam',
      icon: SplitSquareVertical,
    },
    {
      mode: FramingMode.CENTER_CROP,
      title: 'Single Full Screen',
      subtitle: 'Zooms center speaker to fill phone • Subtitles at Bottom',
      badge: 'Best for Talking Head',
      icon: UserSquare2,
    },
    {
      mode: FramingMode.BLUR_FIT,
      title: 'Full Wide + Blur',
      subtitle: 'Keeps full wide video with blurred top/bottom',
      badge: 'No Cropping',
      icon: Maximize2,
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      {modes.map((item) => {
        const isSelected = selectedMode === item.mode;
        return (
          <button
            key={item.mode}
            type="button"
            onClick={() => onSelectMode(item.mode)}
            className={`p-3.5 rounded-[22px] border text-left transition-all cursor-pointer flex flex-col justify-between gap-3 ${isSelected
              ? 'bg-[#141414] text-white border-[#141414] shadow-md scale-[1.01]'
              : 'bg-white text-[#141414] border-[#E6E4DF] hover:border-[#E06348]'
              }`}
          >
            {/* Visual Mini 9:16 Phone Screen Diagram */}
            <div className="w-full flex items-center gap-3">
              <div
                className={`w-12 h-20 rounded-xl border-2 shrink-0 overflow-hidden relative flex flex-col ${isSelected ? 'border-white/30 bg-zinc-900' : 'border-[#141414]/20 bg-[#F4F3EF]'
                  }`}
              >
                {item.mode === FramingMode.SPLIT_SCREEN ? (
                  <>
                    {/* Top Half: Facecam */}
                    <div className="h-1/2 w-full bg-[#E06348]/25 border-b border-[#E06348] flex items-center justify-center text-[8px] font-extrabold text-[#E06348]">
                      CAM
                    </div>
                    {/* Bottom Half: Main Screen */}
                    <div className="h-1/2 w-full bg-zinc-500/20 flex items-center justify-center text-[8px] font-bold opacity-75">
                      VIDEO
                    </div>
                    {/* Center Seam Subtitles Pill */}
                    <div className="absolute inset-x-1 top-1/2 -translate-y-1/2 py-0.5 rounded bg-[#E06348] text-white text-[7px] font-extrabold text-center shadow-xs">
                      SUBTITLES
                    </div>
                  </>
                ) : item.mode === FramingMode.CENTER_CROP ? (
                  <>
                    <div className="flex-1 w-full flex items-center justify-center text-[8px] font-bold opacity-70">
                      FULL 9:16
                    </div>
                    <div className="mb-1.5 mx-1 py-0.5 rounded bg-[#E06348] text-white text-[7px] font-extrabold text-center">
                      SUBTITLES
                    </div>
                  </>
                ) : (
                  <>
                    <div className="h-1/4 w-full bg-zinc-400/20" />
                    <div className="h-2/4 w-full bg-[#E06348]/25 border-y border-[#E06348]/50 flex items-center justify-center text-[7px] font-extrabold text-[#E06348]">
                      16:9 FIT
                    </div>
                    <div className="h-1/4 w-full bg-zinc-400/20 flex items-center justify-center">
                      <span className="px-1 rounded bg-[#E06348] text-white text-[6px] font-extrabold">
                        SUBS
                      </span>
                    </div>
                  </>
                )}
              </div>

              <div className="min-w-0">
                <span
                  className={`inline-block px-2 py-0.5 rounded-full text-[9px] font-bold mb-1 ${isSelected
                    ? 'bg-[#E06348] text-white'
                    : 'bg-[#F4F3EF] text-[#E06348]'
                    }`}
                >
                  {item.badge}
                </span>
                <div className="text-xs font-bold leading-snug">
                  {item.title}
                </div>
                <div
                  className={`text-[10px] leading-tight mt-0.5 ${isSelected ? 'text-white/75' : 'text-[#7A7A7A]'
                    }`}
                >
                  {item.subtitle}
                </div>
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
};

/**
 * 3. Easy 3-Step Visual Explanation Widget
 * Plain-English guide so anyone understands the whole app in 5 seconds.
 */
export const EasyHowItWorksWidget: React.FC<{
  health?: HealthResponse;
}> = ({ health }) => {
  const steps = [
    {
      num: '1',
      title: 'Paste YouTube Link & Pick Layout',
      desc: 'Choose "Facecam Split (Up & Down)" for center subtitles, or "Single Full Screen".',
      icon: Sparkles,
    },
    {
      num: '2',
      title: 'AI Finds 10–15 Viral Shorts',
      desc: 'Automatically cuts the best moments and burns animated word-by-word captions.',
      icon: SplitSquareVertical,
    },
    {
      num: '3',
      title: 'Open Folder & Upload to YouTube',
      desc: 'Every Short is saved as an MP4 video + a TXT file with ready-to-copy Title & Hashtags.',
      icon: FolderOpen,
    },
  ];

  return (
    <div className="rounded-[32px] bg-[#F4F3EF] border border-[#ECEAE4] p-6 bento-card-hover flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold text-[#141414]">
            How ClipBatch Works
          </h3>
          <p className="text-xs text-[#7A7A7A]">
            3 simple steps from YouTube link to finished Shorts
          </p>
        </div>
        <span className="px-3 py-1 rounded-full bg-white border border-[#E6E4DF] text-xs font-bold text-[#E06348]">
          Easy Guide
        </span>
      </div>

      <div className="space-y-2.5">
        {steps.map((s) => (
          <div
            key={s.num}
            className="p-3.5 rounded-[20px] bg-white border border-[#EFECE6] flex items-start gap-3"
          >
            <span className="w-7 h-7 rounded-full bg-[#141414] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
              {s.num}
            </span>
            <div>
              <div className="text-xs font-bold text-[#141414]">{s.title}</div>
              <div className="text-[11px] text-[#7A7A7A] leading-snug mt-0.5">
                {s.desc}
              </div>
            </div>
          </div>
        ))}
      </div>

      {!health?.ok && (
        <Link
          to="/settings"
          className="px-4 py-2.5 rounded-full bg-[#E06348]/15 text-[#E06348] text-xs font-bold text-center hover:bg-[#E06348] hover:text-white transition-colors"
        >
          Click here to check Database, FFmpeg & API Key setup →
        </Link>
      )}
    </div>
  );
};

// Keep backwards-compatible exports for other pages
export const PipelineGaugeWidget = PcStorageWidget;
export const QuickWorkflowGuideWidget = EasyHowItWorksWidget;
export const ShortsDotMatrixWidget: React.FC<{
  totalReadyShortsCount: number;
  totalVideosCount: number;
}> = ({ totalReadyShortsCount, totalVideosCount }) => (
  <div className="rounded-[28px] bg-[#F4F3EF] border border-[#ECEAE4] p-5 bento-card-hover flex items-center justify-between">
    <div>
      <div className="text-xs font-bold text-[#8E8E8E] uppercase">Total Shorts Created</div>
      <div className="text-2xl font-extrabold text-[#141414] mt-0.5">
        <span className="text-[#E06348]">{totalReadyShortsCount}</span> Shorts
      </div>
      <div className="text-xs text-[#7A7A7A] mt-0.5">
        From {totalVideosCount} YouTube videos
      </div>
    </div>
    <div className="grid grid-cols-5 gap-1.5">
      {Array.from({ length: 15 }).map((_, i) => (
        <span
          key={i}
          className={`w-2.5 h-2.5 rounded-full ${i < Math.min(15, Math.max(3, totalReadyShortsCount))
            ? 'bg-[#E06348]'
            : 'bg-[#DCDAD3]'
            }`}
        />
      ))}
    </div>
  </div>
);

export const ViralityWaveWidget: React.FC<{
  averageScore?: number;
  defaultShortCount?: number;
}> = ({ defaultShortCount = 12 }) => (
  <div className="rounded-[28px] bg-[#F4F3EF] border border-[#ECEAE4] p-5 bento-card-hover flex items-center justify-between">
    <div>
      <div className="text-xs font-bold text-[#141414]">Mobile Screen Ratio</div>
      <div className="text-xs text-[#7A7A7A] mt-0.5">
        1080×1920 Vertical MP4 • {defaultShortCount} Shorts per batch
      </div>
    </div>
    <span className="px-3 py-1 rounded-full bg-[#141414] text-white text-xs font-bold">
      9:16 HD
    </span>
  </div>
);

export const ConcentricYieldWidget = EasyHowItWorksWidget;
