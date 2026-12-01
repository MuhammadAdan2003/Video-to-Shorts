import fs from 'node:fs/promises';
import path from 'node:path';
import type { CaptionWord } from '@clip-batch/shared';
import { env } from '../config/env.js';
import { formatAssTime } from '../utils/time.js';

export interface GenerateAssSubtitleOptions {
  clipId: string;
  words: CaptionWord[];
  clipDurationSec: number;
  framingMode?: string; // When SPLIT_SCREEN, subtitles render in the exact center seam (Alignment=5)
  highlightColor?: string; // ASS BGR hex e.g. "&H0000FFFF" (yellow)
  fontSize?: number; // Default 72
  marginV?: number; // Default 380
  showHookBanner?: boolean;
  hookHeadline?: string | null;
}

export interface WordChunk {
  words: CaptionWord[];
  startSec: number;
  endSec: number;
}

/**
 * Escapes characters that could break ASS dialogue lines.
 */
export function sanitizeAssText(text: string): string {
  return text
    .replace(/\\/g, '')
    .replace(/\{/g, '(')
    .replace(/\}/g, ')')
    .replace(/\r?\n/g, ' ')
    .trim();
}

/**
 * Normalizes an ASS BGR color string so it always ends with `&` inside override tags
 * and never has trailing `&` in Style definitions.
 */
export function normalizeAssColor(color: string, forInlineTag: boolean): string {
  const cleaned = color.trim().replace(/&+$/, '');
  const withPrefix = cleaned.startsWith('&H') ? cleaned : `&H0000FFFF`;
  return forInlineTag ? `${withPrefix}&` : withPrefix;
}

/**
 * Groups individual word timestamps into 3-4 word display chunks (~1.2s max per chunk,
 * or breaks early on pause > 0.45s or sentence-ending punctuation).
 */
export function groupWordsIntoChunks(
  words: CaptionWord[],
  maxWordsPerChunk = 4,
  maxChunkDurationSec = 1.25
): WordChunk[] {
  const validWords = words
    .map((w) => ({
      word: sanitizeAssText(w.word),
      start: Math.max(0, Number(w.start)),
      end: Math.max(Number(w.start) + 0.04, Number(w.end)),
    }))
    .filter((w) => w.word.length > 0);

  const chunks: WordChunk[] = [];
  let current: CaptionWord[] = [];

  for (let i = 0; i < validWords.length; i++) {
    const word = validWords[i]!;
    if (current.length === 0) {
      current.push(word);
      continue;
    }

    const firstWord = current[0]!;
    const prevWord = current[current.length - 1]!;
    const chunkDuration = word.end - firstWord.start;
    const silenceGap = word.start - prevWord.end;
    const prevEndedSentence = /[.!?]$/.test(prevWord.word);

    if (
      current.length >= maxWordsPerChunk ||
      chunkDuration > maxChunkDurationSec ||
      silenceGap > 0.45 ||
      prevEndedSentence
    ) {
      chunks.push({
        words: current,
        startSec: firstWord.start,
        endSec: prevWord.end,
      });
      current = [word];
    } else {
      current.push(word);
    }
  }

  if (current.length > 0) {
    chunks.push({
      words: current,
      startSec: current[0]!.start,
      endSec: current[current.length - 1]!.end,
    });
  }

  return chunks;
}

/**
 * Builds the complete `.ass` subtitle script string with:
 * - `Default` style: Hormozi-style bold uppercase center-bottom captions (`Alignment=2, MarginV=380`)
 *   with thick black outline (`Outline=5, Shadow=2`) and active word highlighted in `highlightColor`.
 * - `HookBanner` style: Optional `0.0s–3.5s` top-center hook headline (`Alignment=8, MarginV=160`)
 *   with opaque dark background box (`BorderStyle=3`).
 */
export function buildAssSubtitleContent(options: GenerateAssSubtitleOptions): string {
  const {
    words,
    clipDurationSec,
    framingMode,
    highlightColor = '&H0000FFFF',
    fontSize = 72,
    marginV = 380,
    showHookBanner = true,
    hookHeadline,
  } = options;

  const activeColorTag = normalizeAssColor(highlightColor, true);
  const whiteColorTag = '&H00FFFFFF&';

  // For Facecam Split-Screen (2 screens up & down), place captions in the exact center seam (Alignment=5, MarginV=0)
  const isSplitScreen = framingMode === 'SPLIT_SCREEN';
  const defaultAlignment = isSplitScreen ? 5 : 2;
  const effectiveMarginV = isSplitScreen ? 0 : marginV;

  const header = `[Script Info]
Title: ClipBatch Hormozi Captions
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,${fontSize},&H00FFFFFF,&H0000FFFF,&H00000000,&H80000000,-1,0,0,0,100,100,1,0,1,6,3,${defaultAlignment},60,60,${effectiveMarginV},1
Style: HookBanner,Arial,54,&H0000FFFF,&H00FFFFFF,&H00000000,&HC0000000,-1,0,0,0,100,100,1,0,3,16,0,8,70,70,160,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text`;

  const dialogueLines: string[] = [];

  // Optional 0.0s -> 3.5s Hook Banner at top-center (Alignment=8, MarginV=160)
  if (showHookBanner && hookHeadline && hookHeadline.trim().length > 0) {
    const cleanHook = sanitizeAssText(hookHeadline).toUpperCase();
    const bannerEnd = Math.min(3.5, Math.max(1.5, clipDurationSec));
    dialogueLines.push(
      `Dialogue: 1,${formatAssTime(0)},${formatAssTime(bannerEnd)},HookBanner,,0,0,0,,${cleanHook}`
    );
  }

  const chunks = groupWordsIntoChunks(words);

  for (const chunk of chunks) {
    for (let i = 0; i < chunk.words.length; i++) {
      const activeWord = chunk.words[i]!;
      const nextWord = chunk.words[i + 1];

      const eventStart = activeWord.start;
      // Hold the highlighted word until the next word in the chunk begins (or activeWord.end for the last word)
      const eventEnd = nextWord
        ? Math.max(activeWord.end, Math.min(nextWord.start, activeWord.end + 0.18))
        : activeWord.end;

      if (eventEnd <= eventStart) continue;

      const renderedTokens = chunk.words.map((w, idx) => {
        const upper = w.word.toUpperCase();
        if (idx === i) {
          return `{\\c${activeColorTag}\\fscx108\\fscy108}${upper}{\\c${whiteColorTag}\\fscx100\\fscy100}`;
        }
        return upper;
      });

      const lineText = renderedTokens.join(' ');
      dialogueLines.push(
        `Dialogue: 0,${formatAssTime(eventStart)},${formatAssTime(eventEnd)},Default,,0,0,0,,${lineText}`
      );
    }
  }

  return `${header}\n${dialogueLines.join('\n')}\n`;
}

/**
 * Generates an `.ass` subtitle file on disk in `WORK_DIR/captions/<clipId>.ass` and returns its absolute path.
 */
export async function writeAssSubtitleFile(options: GenerateAssSubtitleOptions): Promise<string> {
  await fs.mkdir(env.CAPTIONS_DIR_ABS, { recursive: true });
  const assFilePath = path.join(env.CAPTIONS_DIR_ABS, `${options.clipId}.ass`);
  const content = buildAssSubtitleContent(options);
  await fs.writeFile(assFilePath, content, 'utf8');
  return assFilePath;
}
