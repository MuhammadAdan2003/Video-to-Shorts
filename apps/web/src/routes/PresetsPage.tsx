import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  SlidersHorizontal,
  Plus,
  Star,
  Trash2,
  Check,
  Edit3,
  SplitSquareVertical,
  UserSquare2,
  Maximize2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  FramingMode,
  type CreatePresetRequest,
  type LayoutPresetDto,
} from '@clip-batch/shared';
import { api } from '../lib/api.js';
import { Select2, type Select2Option } from '../components/Select2.js';
import {
  EasyHowItWorksWidget,
  ViralityWaveWidget,
} from '../components/BentoWidgets.js';

const PRESET_FRAMING_OPTIONS: Select2Option[] = [
  {
    value: FramingMode.SPLIT_SCREEN,
    label: 'SPLIT_SCREEN (Facecam Up & Down)',
    description: '2 vertical screens + Subtitles in Center',
    badge: 'Center Subs',
    icon: <SplitSquareVertical className="w-4 h-4" />,
  },
  {
    value: FramingMode.CENTER_CROP,
    label: 'CENTER_CROP (Talking Head 9:16)',
    description: 'Single full 9:16 screen + Bottom Subtitles',
    badge: 'Bottom Subs',
    icon: <UserSquare2 className="w-4 h-4" />,
  },
  {
    value: FramingMode.BLUR_FIT,
    label: 'BLUR_FIT (Full Wide + Blur)',
    description: 'Full 16:9 video over blurred 9:16 background',
    badge: '16:9 Fit',
    icon: <Maximize2 className="w-4 h-4" />,
  },
];

const ASS_COLOR_OPTIONS = [
  { label: 'Hormozi Yellow', value: '&H0000FFFF', previewHex: '#FACC15' },
  { label: 'Neon Green', value: '&H0000FF00', previewHex: '#22C55E' },
  { label: 'Orange Gold', value: '&H0000A5FF', previewHex: '#E06348' },
  { label: 'Electric Cyan', value: '&H00FFFF00', previewHex: '#06B6D4' },
  { label: 'Pure White', value: '&H00FFFFFF', previewHex: '#FFFFFF' },
];

export const PresetsPage: React.FC = () => {
  const queryClient = useQueryClient();

  const { data: presets = [] } = useQuery({
    queryKey: ['presets'],
    queryFn: api.getPresets,
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [framingMode, setFramingMode] = useState<FramingMode>(FramingMode.CENTER_CROP);
  const [captionColor, setCaptionColor] = useState('&H0000FFFF');
  const [captionFontSize, setCaptionFontSize] = useState(72);
  const [captionMarginV, setCaptionMarginV] = useState(380);
  const [showHookBanner, setShowHookBanner] = useState(true);
  const [isDefault, setIsDefault] = useState(false);

  const [camX, setCamX] = useState(0.0);
  const [camY, setCamY] = useState(0.0);
  const [camW, setCamW] = useState(0.28);
  const [camH, setCamH] = useState(0.35);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setFramingMode(FramingMode.CENTER_CROP);
    setCaptionColor('&H0000FFFF');
    setCaptionFontSize(72);
    setCaptionMarginV(380);
    setShowHookBanner(true);
    setIsDefault(false);
    setCamX(0.0);
    setCamY(0.0);
    setCamW(0.28);
    setCamH(0.35);
  };

  const loadPresetIntoForm = (preset: LayoutPresetDto) => {
    setEditingId(preset.id);
    setName(preset.name);
    setFramingMode(preset.framingMode);
    setCaptionColor(preset.captionColor);
    setCaptionFontSize(preset.captionFontSize);
    setCaptionMarginV(preset.captionMarginV);
    setShowHookBanner(preset.showHookBanner);
    setIsDefault(preset.isDefault);
    if (preset.cropConfigJson?.cam) {
      setCamX(preset.cropConfigJson.cam.x);
      setCamY(preset.cropConfigJson.cam.y);
      setCamW(preset.cropConfigJson.cam.w);
      setCamH(preset.cropConfigJson.cam.h);
    }
  };

  const createMutation = useMutation({
    mutationFn: api.createPreset,
    onSuccess: () => {
      toast.success('Layout preset created!');
      resetForm();
      void queryClient.invalidateQueries({ queryKey: ['presets'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to create preset');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<CreatePresetRequest> }) =>
      api.updatePreset(id, data),
    onSuccess: () => {
      toast.success('Layout preset updated!');
      resetForm();
      void queryClient.invalidateQueries({ queryKey: ['presets'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to update preset');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: api.deletePreset,
    onSuccess: () => {
      toast.success('Preset deleted.');
      void queryClient.invalidateQueries({ queryKey: ['presets'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to delete preset');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Preset name is required.');
      return;
    }

    const payload: CreatePresetRequest = {
      name: name.trim(),
      framingMode,
      cropConfigJson:
        framingMode === FramingMode.SPLIT_SCREEN
          ? {
              cam: {
                x: Number(camX),
                y: Number(camY),
                w: Number(camW),
                h: Number(camH),
              },
              main: { x: 0.15, y: 0.0, w: 0.7, h: 1.0 },
            }
          : null,
      captionColor,
      captionFontSize: Number(captionFontSize),
      captionMarginV: Number(captionMarginV),
      showHookBanner,
      isDefault,
    };

    if (editingId) {
      updateMutation.mutate({ id: editingId, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-[#141414] flex items-center gap-2">
            <SlidersHorizontal className="w-5 h-5 text-[#E06348]" />
            Layout & Caption Theme Presets
          </h2>
          <p className="text-xs text-[#8E8E8E] mt-1">
            Configure 9:16 vertical framing modes, Hormozi active-word highlight colors, font sizes, and top hook banners.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Existing Presets List */}
        <div className="lg:col-span-2 space-y-4">
          {presets.map((preset) => {
            const colorInfo =
              ASS_COLOR_OPTIONS.find((c) => c.value === preset.captionColor) ??
              ASS_COLOR_OPTIONS[0]!;

            return (
              <div
                key={preset.id}
                className={`p-5 rounded-[28px] bg-[#F4F3EF] border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  preset.isDefault ? 'border-[#E06348]' : 'border-[#ECEAE4]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-base font-bold text-[#141414]">
                      {preset.name}
                    </h3>
                    {preset.isDefault && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E06348] text-white">
                        <Star className="w-3 h-3 fill-white text-white" />
                        Default
                      </span>
                    )}
                    <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E6E4DF] text-xs font-semibold text-[#141414]">
                      {preset.framingMode}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-[#7A7A7A] font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="w-3 h-3 rounded-full border border-black/15"
                        style={{ backgroundColor: colorInfo.previewHex }}
                      />
                      Highlight: {colorInfo.label}
                    </span>
                    <span>Font Size: {preset.captionFontSize}px</span>
                    <span>MarginV: {preset.captionMarginV}px</span>
                    <span>
                      Hook Banner: {preset.showHookBanner ? 'Enabled (3.5s)' : 'Off'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!preset.isDefault && (
                    <button
                      type="button"
                      onClick={() =>
                        updateMutation.mutate({
                          id: preset.id,
                          data: { isDefault: true },
                        })
                      }
                      className="px-3.5 py-2 rounded-full bg-white hover:bg-[#141414] text-[#141414] hover:text-white border border-[#E6E4DF] text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5 text-[#E06348]" />
                      Set Default
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => loadPresetIntoForm(preset)}
                    className="w-9 h-9 rounded-full bg-white hover:bg-[#141414] text-[#141414] hover:text-white border border-[#E6E4DF] flex items-center justify-center transition-colors cursor-pointer"
                    title="Edit preset"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Delete preset "${preset.name}"?`)) {
                        deleteMutation.mutate(preset.id);
                      }
                    }}
                    className="w-9 h-9 rounded-full bg-white hover:bg-rose-50 text-[#8E8E8E] hover:text-rose-600 border border-[#E6E4DF] flex items-center justify-center transition-colors cursor-pointer"
                    title="Delete preset"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Create / Edit Preset Form */}
        <div className="p-6 rounded-[32px] bg-[#F4F3EF] border border-[#ECEAE4] h-fit space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#141414] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#E06348]" />
              {editingId ? 'Edit Preset' : 'Create New Preset'}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-[#8E8E8E] hover:text-[#141414] cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-[#5C5C5C] block mb-1">
                Preset Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Podcast Yellow Hormozi"
                className="w-full px-3.5 py-2.5 rounded-2xl bg-white border border-[#E6E4DF] text-sm font-semibold text-[#141414]"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-[#5C5C5C] block mb-1">
                Framing Mode (Select2)
              </label>
              <Select2
                value={framingMode}
                options={PRESET_FRAMING_OPTIONS}
                onChange={(val) => setFramingMode(val as FramingMode)}
              />
            </div>

            {framingMode === FramingMode.SPLIT_SCREEN && (
              <div className="p-3.5 rounded-2xl bg-white border border-[#E6E4DF] space-y-2">
                <span className="text-xs font-bold text-[#141414] block">
                  Facecam Crop Region (Normalized 0.0 – 1.0)
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-[#8E8E8E]">X Offset</label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      max={0.9}
                      value={camX}
                      onChange={(e) => setCamX(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-xl bg-[#FAF9F6] border border-[#E6E4DF] text-xs font-bold text-[#141414]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#8E8E8E]">Y Offset</label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      max={0.9}
                      value={camY}
                      onChange={(e) => setCamY(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-xl bg-[#FAF9F6] border border-[#E6E4DF] text-xs font-bold text-[#141414]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#8E8E8E]">Width (W)</label>
                    <input
                      type="number"
                      step="0.01"
                      min={0.05}
                      max={1}
                      value={camW}
                      onChange={(e) => setCamW(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-xl bg-[#FAF9F6] border border-[#E6E4DF] text-xs font-bold text-[#141414]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#8E8E8E]">Height (H)</label>
                    <input
                      type="number"
                      step="0.01"
                      min={0.05}
                      max={1}
                      value={camH}
                      onChange={(e) => setCamH(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-xl bg-[#FAF9F6] border border-[#E6E4DF] text-xs font-bold text-[#141414]"
                    />
                  </div>
                </div>
              </div>
            )}

            <div>
              <label className="text-xs font-semibold text-[#5C5C5C] block mb-1">
                Active Word Highlight Color (Select2)
              </label>
              <Select2
                value={captionColor}
                options={ASS_COLOR_OPTIONS.map((opt) => ({
                  value: opt.value,
                  label: opt.label,
                  description: `ASS Color Code: ${opt.value}`,
                  colorHex: opt.previewHex,
                }))}
                onChange={(val) => setCaptionColor(val)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-[#5C5C5C] block mb-1">
                  Font Size (px)
                </label>
                <input
                  type="number"
                  min={40}
                  max={110}
                  value={captionFontSize}
                  onChange={(e) => setCaptionFontSize(Number(e.target.value))}
                  className="w-full px-3.5 py-2 rounded-2xl bg-white border border-[#E6E4DF] text-sm font-bold text-[#141414]"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#5C5C5C] block mb-1">
                  Bottom MarginV
                </label>
                <input
                  type="number"
                  min={150}
                  max={700}
                  value={captionMarginV}
                  onChange={(e) => setCaptionMarginV(Number(e.target.value))}
                  className="w-full px-3.5 py-2 rounded-2xl bg-white border border-[#E6E4DF] text-sm font-bold text-[#141414]"
                />
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2 text-xs font-medium text-[#141414] cursor-pointer">
                <input
                  type="checkbox"
                  checked={showHookBanner}
                  onChange={(e) => setShowHookBanner(e.target.checked)}
                  className="accent-[#E06348]"
                />
                Render 0.0s – 3.5s Top Hook Headline Banner
              </label>

              <label className="flex items-center gap-2 text-xs font-medium text-[#141414] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                  className="accent-[#E06348]"
                />
                Set as default preset for new batches
              </label>
            </div>

            <button
              type="submit"
              disabled={createMutation.isPending || updateMutation.isPending}
              className="w-full py-3 rounded-full bg-[#E06348] hover:bg-[#d1563b] text-white font-semibold text-xs transition-colors cursor-pointer shadow-[0_8px_20px_rgba(224,99,72,0.28)]"
            >
              {editingId ? 'Save Preset Changes' : 'Create Preset'}
            </button>
          </form>

          <div className="pt-2">
            <ViralityWaveWidget averageScore={95} defaultShortCount={12} />
          </div>
          <div>
            <EasyHowItWorksWidget />
          </div>
        </div>
      </div>
    </div>
  );
};
