import React, { useEffect, useState } from 'react';
import { X, Scissors, RefreshCw, Save, MessageSquareText, SplitSquareVertical, UserSquare2, Maximize2 } from 'lucide-react';
import { FramingMode, type CaptionWord, type ShortClipDto } from '@clip-batch/shared';
import { Select2, type Select2Option } from './Select2.js';

const FRAMING_SELECT2_OPTIONS: Select2Option[] = [
  {
    value: FramingMode.SPLIT_SCREEN,
    label: 'Facecam Split (Up & Down)',
    description: '2 screens on mobile ratio + Subtitles in Center',
    badge: 'Center Subs',
    icon: <SplitSquareVertical className="w-4 h-4" />,
  },
  {
    value: FramingMode.CENTER_CROP,
    label: 'Single Full Screen (9:16 Crop)',
    description: 'Zooms center speaker + Subtitles at Bottom',
    badge: 'Bottom Subs',
    icon: <UserSquare2 className="w-4 h-4" />,
  },
  {
    value: FramingMode.BLUR_FIT,
    label: 'Full Wide + Blur Background',
    description: 'Keeps full 16:9 wide video over blurred 9:16 frame',
    badge: 'No Crop',
    icon: <Maximize2 className="w-4 h-4" />,
  },
];

interface ClipEditDrawerProps {
  clip: ShortClipDto | null;
  onClose: () => void;
  onSaveAndRerender: (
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
  ) => Promise<void>;
  isSaving: boolean;
}

export const ClipEditDrawer: React.FC<ClipEditDrawerProps> = ({
  clip,
  onClose,
  onSaveAndRerender,
  isSaving,
}) => {
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(30);
  const [framingMode, setFramingMode] = useState<FramingMode>(FramingMode.CENTER_CROP);
  const [hookHeadline, setHookHeadline] = useState('');
  const [ytTitle, setYtTitle] = useState('');
  const [ytDescription, setYtDescription] = useState('');
  const [hashtagsText, setHashtagsText] = useState('');
  const [captionWords, setCaptionWords] = useState<CaptionWord[]>([]);
  const [wordsModified, setWordsModified] = useState(false);

  useEffect(() => {
    if (clip) {
      setStartSec(clip.startSec);
      setEndSec(clip.endSec);
      setFramingMode(clip.framingMode);
      setHookHeadline(clip.hookHeadline ?? '');
      setYtTitle(clip.ytTitle);
      setYtDescription(clip.ytDescription);
      setHashtagsText(clip.ytHashtags.join(' '));
      setCaptionWords(
        Array.isArray(clip.captionWordsJson)
          ? clip.captionWordsJson.map((w) => ({ ...w }))
          : []
      );
      setWordsModified(false);
    }
  }, [clip]);

  if (!clip) return null;

  const duration = Math.max(0, Number((endSec - startSec).toFixed(2)));

  const handleWordTextChange = (index: number, newWord: string) => {
    setWordsModified(true);
    setCaptionWords((prev) => {
      const next = [...prev];
      if (next[index]) {
        next[index] = { ...next[index]!, word: newWord };
      }
      return next;
    });
  };

  const buildPayload = () => {
    const parsedHashtags = hashtagsText
      .split(/[\s,]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => (t.startsWith('#') ? t : `#${t}`));

    return {
      startSec: Number(startSec),
      endSec: Number(endSec),
      framingMode,
      hookHeadline: hookHeadline.trim() || null,
      ytTitle: ytTitle.trim() || clip.ytTitle,
      ytDescription: ytDescription.trim(),
      ytHashtags: parsedHashtags,
      ...(wordsModified ? { captionWordsJson: captionWords } : {}),
    };
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-xs p-3 sm:p-5">
      <div className="w-full max-w-xl bg-[#FAF9F6] border border-white rounded-[36px] h-full flex flex-col shadow-2xl overflow-hidden">
        {/* Drawer Header */}
        <div className="px-6 py-5 border-b border-[#EFECE6] bg-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#E06348]/15 flex items-center justify-center text-[#E06348]">
              <Scissors className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#141414]">
                Edit & Trim Short #{clip.rank}
              </h3>
              <p className="text-xs text-[#8E8E8E]">
                Adjust timestamps, framing layout, hook banner, or fix caption typos
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#F4F3EF] hover:bg-[#141414] text-[#141414] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Drawer Scrollable Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {/* Trim Start / End Seconds */}
          <div className="p-5 rounded-[24px] bg-white border border-[#EFECE6] space-y-3 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#8E8E8E]">
                Trim Source Timestamps (Seconds)
              </span>
              <span
                className={`text-xs font-bold px-3 py-1 rounded-full ${
                  duration >= 5 && duration <= 60
                    ? 'bg-[#141414] text-white'
                    : 'bg-rose-100 text-rose-600'
                }`}
              >
                Duration: {duration}s
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-[#5C5C5C] block mb-1">
                  Start (sec)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  value={startSec}
                  onChange={(e) => setStartSec(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF9F6] border border-[#E6E4DF] text-sm font-bold text-[#141414]"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#5C5C5C] block mb-1">
                  End (sec)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={startSec + 5}
                  value={endSec}
                  onChange={(e) => setEndSec(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF9F6] border border-[#E6E4DF] text-sm font-bold text-[#141414]"
                />
              </div>
            </div>
            <p className="text-[11px] text-[#8E8E8E]">
              Tip: Changing Start or End timestamps automatically re-slices caption words from the full transcript.
            </p>
          </div>

          {/* Framing Mode Override */}
          <div className="p-5 rounded-[24px] bg-white border border-[#EFECE6] space-y-3 shadow-2xs">
            <div>
              <label className="text-xs font-bold text-[#141414] block mb-1.5">
                9:16 Vertical Framing Mode (Select2)
              </label>
              <Select2
                value={framingMode}
                options={FRAMING_SELECT2_OPTIONS}
                onChange={(val) => setFramingMode(val as FramingMode)}
              />
            </div>

            <div>
              <label className="text-xs font-bold text-[#141414] block mb-1.5">
                Top Hook Banner Text (0.0s – 3.5s)
              </label>
              <input
                type="text"
                value={hookHeadline}
                onChange={(e) => setHookHeadline(e.target.value)}
                placeholder="e.g. WHY 99% OF CREATORS FAIL"
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF9F6] border border-[#E6E4DF] text-sm font-semibold text-[#141414]"
              />
            </div>
          </div>

          {/* YouTube SEO Metadata */}
          <div className="space-y-3 p-5 rounded-[24px] bg-white border border-[#EFECE6] shadow-2xs">
            <span className="text-xs font-bold uppercase tracking-wider text-[#8E8E8E] block">
              YouTube Upload Title, Description & Hashtags
            </span>

            <div>
              <label className="text-xs font-semibold text-[#5C5C5C] block mb-1">
                YouTube Title
              </label>
              <input
                type="text"
                value={ytTitle}
                onChange={(e) => setYtTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF9F6] border border-[#E6E4DF] text-sm font-semibold text-[#141414]"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-[#5C5C5C] block mb-1">
                YouTube Description
              </label>
              <textarea
                rows={3}
                value={ytDescription}
                onChange={(e) => setYtDescription(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF9F6] border border-[#E6E4DF] text-sm text-[#141414]"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-[#5C5C5C] block mb-1">
                Hashtags (space separated)
              </label>
              <input
                type="text"
                value={hashtagsText}
                onChange={(e) => setHashtagsText(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF9F6] border border-[#E6E4DF] text-sm font-semibold text-[#E06348]"
              />
            </div>
          </div>

          {/* Word-by-Word Caption Spelling Editor */}
          <div className="space-y-2 p-5 rounded-[24px] bg-white border border-[#EFECE6] shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#8E8E8E] inline-flex items-center gap-1.5">
                <MessageSquareText className="w-3.5 h-3.5 text-[#E06348]" />
                Synced Caption Words ({captionWords.length} words)
              </span>
              {wordsModified && (
                <span className="text-[11px] font-bold text-[#E06348]">Modified</span>
              )}
            </div>
            <p className="text-[11px] text-[#8E8E8E]">
              Click any word below to fix spelling or capitalization while preserving its exact spoken timestamp.
            </p>

            {captionWords.length === 0 ? (
              <p className="text-xs text-[#8E8E8E] py-2">
                No word timestamps available for this clip.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-52 overflow-y-auto p-3 rounded-2xl bg-[#FAF9F6] border border-[#E6E4DF]">
                {captionWords.map((w, idx) => (
                  <div key={idx} className="inline-flex items-center">
                    <input
                      type="text"
                      value={w.word}
                      onChange={(e) => handleWordTextChange(idx, e.target.value)}
                      title={`${w.start.toFixed(2)}s - ${w.end.toFixed(2)}s`}
                      style={{ width: `${Math.max(4, w.word.length + 2)}ch` }}
                      className="px-2 py-1 rounded-lg bg-white border border-[#E6E4DF] focus:border-[#E06348] text-xs font-semibold text-[#141414] text-center focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Drawer Footer Actions */}
        <div className="px-6 py-4 border-t border-[#EFECE6] bg-white flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={isSaving}
            onClick={() => void onSaveAndRerender(clip.id, buildPayload(), false)}
            className="px-5 py-2.5 rounded-full bg-[#F4F3EF] hover:bg-[#EAE8E2] text-[#141414] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            Save Metadata Only
          </button>

          <button
            type="button"
            disabled={isSaving || duration < 5}
            onClick={() => void onSaveAndRerender(clip.id, buildPayload(), true)}
            className="px-6 py-2.5 rounded-full bg-[#E06348] hover:bg-[#d1563b] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-[0_8px_20px_rgba(224,99,72,0.28)]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSaving ? 'animate-spin' : ''}`} />
            {isSaving ? 'Saving & Queuing...' : 'Save & Re-render MP4'}
          </button>
        </div>
      </div>
    </div>
  );
};
