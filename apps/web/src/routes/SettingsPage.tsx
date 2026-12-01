import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Settings,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Save,
  HardDrive,
  Cpu,
  KeyRound,
  Database,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api.js';
import {
  PipelineGaugeWidget,
  QuickWorkflowGuideWidget,
} from '../components/BentoWidgets.js';

export const SettingsPage: React.FC = () => {
  const queryClient = useQueryClient();

  const {
    data: health,
    isFetching: isCheckingHealth,
    refetch: refetchHealth,
  } = useQuery({
    queryKey: ['health'],
    queryFn: api.getHealth,
  });

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: api.getSettings,
  });

  const [exportBaseDir, setExportBaseDir] = useState('./exports');
  const [defaultShortCount, setDefaultShortCount] = useState(12);
  const [defaultMinSec, setDefaultMinSec] = useState(25);
  const [defaultMaxSec, setDefaultMaxSec] = useState(58);
  const [ffmpegConcurrency, setFfmpegConcurrency] = useState(2);
  const [keepSourceVideo, setKeepSourceVideo] = useState(true);

  useEffect(() => {
    if (settings) {
      setExportBaseDir(settings.exportBaseDir);
      setDefaultShortCount(settings.defaultShortCount);
      setDefaultMinSec(settings.defaultMinSec);
      setDefaultMaxSec(settings.defaultMaxSec);
      setFfmpegConcurrency(settings.ffmpegConcurrency);
      setKeepSourceVideo(settings.keepSourceVideo);
    }
  }, [settings]);

  const updateSettingsMutation = useMutation({
    mutationFn: api.updateSettings,
    onSuccess: () => {
      toast.success('Studio settings saved!');
      void queryClient.invalidateQueries({ queryKey: ['settings'] });
      void queryClient.invalidateQueries({ queryKey: ['health'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to save settings');
    },
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (defaultMaxSec < defaultMinSec + 5) {
      toast.error('Default max clip duration must be at least 5s greater than min duration.');
      return;
    }
    updateSettingsMutation.mutate({
      exportBaseDir: exportBaseDir.trim() || './exports',
      defaultShortCount: Number(defaultShortCount),
      defaultMinSec: Number(defaultMinSec),
      defaultMaxSec: Number(defaultMaxSec),
      ffmpegConcurrency: Number(ffmpegConcurrency),
      keepSourceVideo,
    });
  };

  const healthItems = [
    {
      label: 'PostgreSQL Database',
      ok: Boolean(health?.db),
      detail: health?.db ? 'Connected & Prisma ready' : 'Check DATABASE_URL',
      icon: Database,
    },
    {
      label: 'FFmpeg Binary',
      ok: Boolean(health?.binaries.ffmpeg),
      detail: health?.binaries.ffmpeg ? 'Available in PATH / bin' : 'Install ffmpeg',
      icon: Cpu,
    },
    {
      label: 'FFprobe Binary',
      ok: Boolean(health?.binaries.ffprobe),
      detail: health?.binaries.ffprobe ? 'Available in PATH / bin' : 'Install ffprobe',
      icon: Cpu,
    },
    {
      label: 'yt-dlp Binary',
      ok: Boolean(health?.binaries.ytdlp),
      detail: health?.binaries.ytdlp ? 'Available in PATH / bin' : 'Install yt-dlp',
      icon: Cpu,
    },
    {
      label: 'Gemini API Keys (Rotator)',
      ok: (health?.keys.geminiCount ?? 0) > 0,
      detail:
        (health?.keys.geminiCount ?? 0) > 0
          ? `${health?.keys.geminiCount} key(s) active in rotation`
          : 'Set GEMINI_API_KEYS in .env',
      icon: KeyRound,
    },
    {
      label: 'Groq Whisper API Key',
      ok: Boolean(health?.keys.groqConfigured),
      detail: health?.keys.groqConfigured
        ? 'whisper-large-v3-turbo ready'
        : 'Set GROQ_API_KEY in .env',
      icon: KeyRound,
    },
    {
      label: 'Export Directory Writable',
      ok: Boolean(health?.exportDirWritable),
      detail: health?.exportDirWritable ? 'Read/Write verified' : 'Check folder permissions',
      icon: HardDrive,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-[#141414] flex items-center gap-2">
            <Settings className="w-5 h-5 text-[#E06348]" />
            Settings & System Health
          </h2>
          <p className="text-xs text-[#8E8E8E] mt-1">
            Verify pipeline binaries, API keys, and configure default batch export behavior.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refetchHealth()}
          className="px-4 py-2 rounded-full bg-white hover:bg-[#141414] border border-[#E6E4DF] text-xs font-semibold text-[#141414] hover:text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isCheckingHealth ? 'animate-spin' : ''}`} />
          Re-check Health
        </button>
      </div>

      {/* Live System Health Panel */}
      <div className="p-6 rounded-[32px] bg-[#F4F3EF] border border-[#ECEAE4] space-y-4">
        <h3 className="text-base font-bold text-[#141414]">
          Live Pipeline Health Check
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {healthItems.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="p-4 rounded-[22px] bg-white border border-[#EFECE6] flex items-start justify-between gap-3 shadow-2xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#141414]">
                    <Icon className="w-3.5 h-3.5 text-[#E06348]" />
                    {item.label}
                  </div>
                  <p className="text-[11px] text-[#8E8E8E]">{item.detail}</p>
                </div>

                {item.ok ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#141414] text-white shrink-0">
                    <CheckCircle2 className="w-3 h-3 text-[#E06348]" />
                    OK
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E06348]/15 text-[#E06348] shrink-0">
                    <XCircle className="w-3 h-3 text-[#E06348]" />
                    Setup
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Default Studio Settings Form + Animated Guide Widgets */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form
        onSubmit={handleSave}
        className="lg:col-span-7 p-6 rounded-[32px] bg-[#F4F3EF] border border-[#ECEAE4] bento-card-hover space-y-5"
      >
        <h3 className="text-base font-bold text-[#141414]">
          Default Export & Rendering Preferences
        </h3>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[#5C5C5C] block">
            Local Export Base Directory
          </label>
          <input
            type="text"
            value={exportBaseDir}
            onChange={(e) => setExportBaseDir(e.target.value)}
            className="w-full px-4 py-2.5 rounded-2xl bg-white border border-[#E6E4DF] text-sm font-bold text-[#141414] font-mono"
          />
          <p className="text-[11px] text-[#8E8E8E]">
            Every batch creates an organized subfolder inside this directory containing numbered `.mp4` Shorts, copy-paste `.txt` upload metadata files, and `manifest.json`.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-semibold text-[#5C5C5C] block mb-1">
              Default Shorts Count (10–15)
            </label>
            <input
              type="number"
              min={10}
              max={15}
              value={defaultShortCount}
              onChange={(e) => setDefaultShortCount(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-white border border-[#E6E4DF] text-sm font-bold text-[#141414]"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-[#5C5C5C] block mb-1">
              FFmpeg Parallel Render Concurrency (1–8)
            </label>
            <input
              type="number"
              min={1}
              max={8}
              value={ffmpegConcurrency}
              onChange={(e) => setFfmpegConcurrency(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-white border border-[#E6E4DF] text-sm font-bold text-[#141414]"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-[#5C5C5C] block mb-1">
              Default Min Clip Duration (15–45s)
            </label>
            <input
              type="number"
              min={15}
              max={45}
              value={defaultMinSec}
              onChange={(e) => setDefaultMinSec(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-white border border-[#E6E4DF] text-sm font-bold text-[#141414]"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-[#5C5C5C] block mb-1">
              Default Max Clip Duration (30–60s)
            </label>
            <input
              type="number"
              min={30}
              max={60}
              value={defaultMaxSec}
              onChange={(e) => setDefaultMaxSec(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-white border border-[#E6E4DF] text-sm font-bold text-[#141414]"
            />
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-xs font-medium text-[#141414] cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={keepSourceVideo}
            onChange={(e) => setKeepSourceVideo(e.target.checked)}
            className="accent-[#E06348]"
          />
          Keep downloaded 1080p source video on disk after batch finishes (required for trimming & re-rendering clips later)
        </label>

        <div className="pt-2">
          <button
            type="submit"
            disabled={updateSettingsMutation.isPending}
            className="px-6 py-3 rounded-full bg-[#E06348] hover:bg-[#d1563b] text-white font-semibold text-xs inline-flex items-center gap-2 cursor-pointer shadow-[0_8px_20px_rgba(224,99,72,0.28)]"
          >
            <Save className="w-4 h-4" />
            {updateSettingsMutation.isPending ? 'Saving...' : 'Save Studio Settings'}
          </button>
        </div>
      </form>

      <div className="lg:col-span-5 space-y-5">
        <PipelineGaugeWidget
          storage={health?.storage}
          isHealthy={Boolean(health?.ok)}
        />
        <QuickWorkflowGuideWidget health={health} />
      </div>
      </div>
    </div>
  );
};
