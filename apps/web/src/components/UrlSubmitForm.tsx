import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Sparkles,
  Youtube,
  Clock,
  Layers,
  Loader2,
  SlidersHorizontal,
  SplitSquareVertical,
  UserSquare2,
  Maximize2,
  CheckCircle2,
} from 'lucide-react';
import { toast } from 'sonner';
import { FramingMode, extractYouTubeId } from '@clip-batch/shared';
import { api } from '../lib/api.js';
import {
  PcStorageWidget,
  PhoneLayoutVisualSelector,
} from './BentoWidgets.js';
import { Select2, type Select2Option } from './Select2.js';

interface UrlSubmitFormProps {
  onSuccessNavigate?: (videoId: string) => void;
  totalVideosCount?: number;
  totalReadyShortsCount?: number;
  totalUploadedShortsCount?: number;
}

const SHORTS_COUNT_OPTIONS: Select2Option[] = [
  { value: '10', label: '10 Viral Shorts', description: 'Fastest batch render', badge: '10 Clips' },
  { value: '11', label: '11 Viral Shorts', description: 'Balanced batch output', badge: '11 Clips' },
  { value: '12', label: '12 Viral Shorts (Recommended)', description: 'Ideal YouTube Shorts batch size', badge: 'Default' },
  { value: '13', label: '13 Viral Shorts', description: 'Extended viral coverage', badge: '13 Clips' },
  { value: '14', label: '14 Viral Shorts', description: 'High-volume batch', badge: '14 Clips' },
  { value: '15', label: '15 Viral Shorts (Maximum)', description: 'Maximum clips from long videos', badge: '15 Max' },
];

const DURATION_PRESET_OPTIONS: Select2Option[] = [
  { value: '15-35', label: 'Fast Punchy Hooks (15s – 35s)', description: 'Best for quick retention spikes', badge: '15s–35s' },
  { value: '25-58', label: 'Standard Viral Shorts (25s – 58s)', description: 'Full story arc under 60 seconds', badge: 'Recommended' },
  { value: '35-60', label: 'Deep Story Shorts (35s – 60s)', description: 'Best for podcasts & explanations', badge: '35s–60s' },
];

export const UrlSubmitForm: React.FC<UrlSubmitFormProps> = ({
  onSuccessNavigate,
}) => {
  const queryClient = useQueryClient();

  const { data: presets = [] } = useQuery({
    queryKey: ['presets'],
    queryFn: api.getPresets,
  });

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: api.getSettings,
  });

  const { data: health } = useQuery({
    queryKey: ['health'],
    queryFn: api.getHealth,
    refetchInterval: 10000,
  });

  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [requestedCount, setRequestedCount] = useState(12);
  const [minClipSec, setMinClipSec] = useState(25);
  const [maxClipSec, setMaxClipSec] = useState(58);
  const [selectedFramingMode, setSelectedFramingMode] = useState<FramingMode>(
    FramingMode.SPLIT_SCREEN
  );
  const [layoutPresetId, setLayoutPresetId] = useState<string>('');

  useEffect(() => {
    if (settings) {
      setRequestedCount(settings.defaultShortCount);
      setMinClipSec(settings.defaultMinSec);
      setMaxClipSec(settings.defaultMaxSec);
    }
  }, [settings]);

  // Match preset to whichever of the 3 visual framing mode cards the user clicked
  useEffect(() => {
    if (presets.length > 0) {
      const matching = presets.find((p) => p.framingMode === selectedFramingMode);
      if (matching) {
        setLayoutPresetId(matching.id);
      } else if (!layoutPresetId && presets[0]) {
        setLayoutPresetId(presets[0].id);
      }
    }
  }, [presets, selectedFramingMode, layoutPresetId]);

  const presetSelect2Options: Select2Option[] = useMemo(() => {
    if (presets.length === 0) {
      return [
        {
          value: 'default-split',
          label: 'Facecam Split-Screen (Up & Down)',
          description: '2 vertical screens + Subtitles in Center',
          badge: '9:16 Split',
          icon: <SplitSquareVertical className="w-4 h-4" />,
        },
        {
          value: 'default-center',
          label: 'Center Talking Head',
          description: 'Single full 9:16 screen + Bottom Subtitles',
          badge: '9:16 Crop',
          icon: <UserSquare2 className="w-4 h-4" />,
        },
        {
          value: 'default-blur',
          label: 'Blurred Full Frame',
          description: 'Full 16:9 video centered over blurred background',
          badge: '16:9 Fit',
          icon: <Maximize2 className="w-4 h-4" />,
        },
      ];
    }

    return presets.map((p) => ({
      value: p.id,
      label: p.name,
      description:
        p.framingMode === FramingMode.SPLIT_SCREEN
          ? '2 Screens Up/Down • Subtitles in Center'
          : p.framingMode === FramingMode.CENTER_CROP
          ? 'Full 9:16 Screen • Subtitles at Bottom'
          : 'Full Wide 16:9 • Blurred Background',
      badge: p.framingMode.replace('_', ' '),
      icon:
        p.framingMode === FramingMode.SPLIT_SCREEN ? (
          <SplitSquareVertical className="w-4 h-4" />
        ) : p.framingMode === FramingMode.CENTER_CROP ? (
          <UserSquare2 className="w-4 h-4" />
        ) : (
          <Maximize2 className="w-4 h-4" />
        ),
    }));
  }, [presets]);

  const createVideoMutation = useMutation({
    mutationFn: api.createVideo,
    onSuccess: (created) => {
      toast.success(
        `Batch Started! Generating ${created.requestedCount} Shorts (${selectedFramingMode.replace('_', ' ')})...`
      );
      setYoutubeUrl('');
      void queryClient.invalidateQueries({ queryKey: ['videos'] });
      if (onSuccessNavigate) {
        onSuccessNavigate(created.id);
      }
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to submit YouTube URL');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = youtubeUrl.trim();
    if (!trimmed) {
      toast.error('Please paste a YouTube URL first.');
      return;
    }
    if (!extractYouTubeId(trimmed)) {
      toast.error('Please enter a valid YouTube watch, youtu.be, or Shorts URL.');
      return;
    }
    if (maxClipSec < minClipSec + 5) {
      toast.error('Max clip length must be at least 5 seconds greater than Min clip length.');
      return;
    }

    createVideoMutation.mutate({
      youtubeUrl: trimmed,
      requestedCount,
      minClipSec,
      maxClipSec,
      layoutPresetId:
        layoutPresetId && !layoutPresetId.startsWith('default-')
          ? layoutPresetId
          : null,
      framingMode: selectedFramingMode,
    });
  };

  const detectedYtId = extractYouTubeId(youtubeUrl);
  const currentDurationKey =
    minClipSec === 15 && maxClipSec === 35
      ? '15-35'
      : minClipSec === 35 && maxClipSec === 60
      ? '35-60'
      : '25-58';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 animate-fade-up">
      {/* LEFT 8 COLS: Step 1 (URL) + Step 2 (All 3 Visual Mobile Screen Layout Options) + Step 3 (Select2 Dropdowns) */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-8 rounded-[32px] bg-[#F4F3EF] p-6 border border-[#ECEAE4] bento-card-hover flex flex-col justify-between gap-5"
      >
        {/* STEP 1: Paste YouTube URL & Animated Generate Button */}
        <div className="bg-white rounded-[24px] p-5 shadow-2xs border border-[#EFECE6] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-full bg-[#141414] text-white text-xs font-bold flex items-center justify-center shadow-xs">
                1
              </span>
              <div>
                <span className="text-base font-bold text-[#141414] flex items-center gap-2">
                  <Youtube className="w-5 h-5 text-[#E06348]" />
                  Paste YouTube Video URL
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {detectedYtId && (
                <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-700 text-xs font-bold inline-flex items-center gap-1 animate-scale-pop">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Valid ID: {detectedYtId}
                </span>
              )}
              <button
                type="button"
                onClick={() =>
                  setYoutubeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')
                }
                className="btn-tactile px-3.5 py-1.5 rounded-full bg-[#F4F3EF] hover:bg-[#141414] text-[#141414] hover:text-white text-xs font-semibold cursor-pointer"
              >
                Paste Sample Link
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="url"
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="Paste YouTube URL here: https://www.youtube.com/watch?v=..."
              className="flex-1 px-4 py-3.5 rounded-2xl bg-[#FAF9F6] border border-[#E8E6E0] text-sm font-semibold text-[#141414] placeholder:text-[#A3A29E] focus:outline-none focus:border-[#E06348] focus:ring-3 focus:ring-[#E06348]/15 transition-all"
            />

            <button
              type="submit"
              disabled={createVideoMutation.isPending}
              className={`btn-tactile px-8 py-3.5 rounded-2xl text-white text-sm font-bold inline-flex items-center justify-center gap-2.5 cursor-pointer shrink-0 ${
                createVideoMutation.isPending
                  ? 'bg-[#141414] animate-pulse'
                  : 'bg-[#E06348] hover:bg-[#d1563b] animate-glow-btn'
              }`}
            >
              {createVideoMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#E06348]" />
                  <span>Starting AI Pipeline...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Generate {requestedCount} Shorts Now</span>
                </>
              )}
            </button>
          </div>

          {/* Animated Live Pipeline Preview Strip when button is clicked */}
          {createVideoMutation.isPending && (
            <div className="p-3.5 rounded-2xl bg-[#FAF9F6] border border-[#E06348]/30 space-y-2 animate-scale-pop">
              <div className="flex items-center justify-between text-xs font-bold text-[#141414]">
                <span className="flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E06348]" />
                  Initializing Download, Whisper Transcription & Gemini Viral Hook Selector...
                </span>
                <span className="text-[#E06348]">Redirecting to Live Tracker</span>
              </div>
              <div className="w-full h-2 rounded-full overflow-hidden bg-[#E6E4DF]">
                <div className="w-full h-full animate-shimmer-bar" />
              </div>
            </div>
          )}
        </div>

        {/* STEP 2: All 3 Visual 9:16 Mobile Ratio Layout Options */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-[#141414] text-white text-xs font-bold flex items-center justify-center">
                2
              </span>
              <span className="text-sm font-bold text-[#141414]">
                Choose 9:16 Mobile Screen Layout (Click Any Card)
              </span>
            </div>
            <span className="px-3 py-1 rounded-full bg-white border border-[#E6E4DF] text-xs font-bold text-[#E06348]">
              Active:{' '}
              {selectedFramingMode === FramingMode.SPLIT_SCREEN
                ? 'Facecam Up & Down (Center Subtitles)'
                : selectedFramingMode === FramingMode.CENTER_CROP
                ? 'Single Full Screen (Bottom Subtitles)'
                : 'Full Wide + Blur Background'}
            </span>
          </div>

          <PhoneLayoutVisualSelector
            selectedMode={selectedFramingMode}
            onSelectMode={setSelectedFramingMode}
          />
        </div>

        {/* STEP 3: Select2 Dropdowns for Preset Theme, Shorts Count, and Duration */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 px-1">
            <span className="w-6 h-6 rounded-full bg-[#141414] text-white text-xs font-bold flex items-center justify-center">
              3
            </span>
            <span className="text-sm font-bold text-[#141414]">
              Batch Settings (Select2 Searchable Dropdowns)
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {/* Select2 #1: Caption & Framing Preset */}
            <div className="bg-white rounded-[22px] p-3.5 border border-[#EFECE6] space-y-1.5">
              <label className="text-[11px] font-bold text-[#7A7A7A] uppercase tracking-wider flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#E06348]" />
                Caption & Layout Preset
              </label>
              <Select2
                size="sm"
                value={layoutPresetId || (presetSelect2Options[0]?.value ?? '')}
                options={presetSelect2Options}
                onChange={(val) => {
                  setLayoutPresetId(val);
                  const found = presets.find((p) => p.id === val);
                  if (found) {
                    setSelectedFramingMode(found.framingMode);
                  } else if (val === 'default-split') {
                    setSelectedFramingMode(FramingMode.SPLIT_SCREEN);
                  } else if (val === 'default-center') {
                    setSelectedFramingMode(FramingMode.CENTER_CROP);
                  } else if (val === 'default-blur') {
                    setSelectedFramingMode(FramingMode.BLUR_FIT);
                  }
                }}
              />
            </div>

            {/* Select2 #2: How Many Shorts (10-15) */}
            <div className="bg-white rounded-[22px] p-3.5 border border-[#EFECE6] space-y-1.5">
              <label className="text-[11px] font-bold text-[#7A7A7A] uppercase tracking-wider flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#E06348]" />
                Number of Shorts
              </label>
              <Select2
                size="sm"
                searchable={false}
                value={String(requestedCount)}
                options={SHORTS_COUNT_OPTIONS}
                onChange={(val) => setRequestedCount(Number(val))}
              />
            </div>

            {/* Select2 #3: Clip Length Window */}
            <div className="bg-white rounded-[22px] p-3.5 border border-[#EFECE6] space-y-1.5">
              <label className="text-[11px] font-bold text-[#7A7A7A] uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#E06348]" />
                Clip Duration ({minClipSec}s – {maxClipSec}s)
              </label>
              <Select2
                size="sm"
                searchable={false}
                value={currentDurationKey}
                options={DURATION_PRESET_OPTIONS}
                onChange={(val) => {
                  const [minStr, maxStr] = val.split('-');
                  setMinClipSec(Number(minStr));
                  setMaxClipSec(Number(maxStr));
                }}
              />
            </div>
          </div>
        </div>
      </form>

      {/* RIGHT 4 COLS: Live PC Storage & Free Space Widget */}
      <div className="lg:col-span-4">
        <PcStorageWidget
          storage={health?.storage}
          isHealthy={Boolean(health?.ok)}
        />
      </div>
    </div>
  );
};
