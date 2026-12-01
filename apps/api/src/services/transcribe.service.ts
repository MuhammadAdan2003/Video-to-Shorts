import fs from 'node:fs';
import Groq from 'groq-sdk';
import type { CaptionWord, TranscriptData, TranscriptSegment } from '@clip-batch/shared';
import { env, isGroqConfigured } from '../config/env.js';
import type { AudioChunkInfo } from './audio.service.js';

export interface RawChunkTranscript {
  offsetSec: number;
  words: CaptionWord[];
  segments: TranscriptSegment[];
}

/**
 * Pure helper that merges word and segment timestamps across multiple audio chunks
 * using each chunk's exact accumulated `offsetSec`.
 */
export function mergeChunkTranscripts(chunkResults: RawChunkTranscript[]): TranscriptData {
  const mergedWords: CaptionWord[] = [];
  const mergedSegments: TranscriptSegment[] = [];

  for (const chunk of chunkResults) {
    const offset = chunk.offsetSec;

    for (const w of chunk.words) {
      const cleanWord = w.word.trim();
      if (!cleanWord) continue;
      mergedWords.push({
        word: cleanWord,
        start: Number((w.start + offset).toFixed(3)),
        end: Number((Math.max(w.start, w.end) + offset).toFixed(3)),
      });
    }

    for (const seg of chunk.segments) {
      const cleanText = seg.text.trim();
      if (!cleanText) continue;
      mergedSegments.push({
        text: cleanText,
        start: Number((seg.start + offset).toFixed(3)),
        end: Number((Math.max(seg.start, seg.end) + offset).toFixed(3)),
      });
    }
  }

  mergedWords.sort((a, b) => a.start - b.start);
  mergedSegments.sort((a, b) => a.start - b.start);

  return {
    words: mergedWords,
    segments: mergedSegments,
  };
}

/**
 * Slices a video's global word transcript into clip-relative words (`0.0s .. clipDurationSec`).
 */
export function sliceCaptionWordsForClip(
  allWords: CaptionWord[],
  clipStartSec: number,
  clipEndSec: number
): CaptionWord[] {
  const clipDuration = Math.max(0.1, clipEndSec - clipStartSec);

  return allWords
    .filter((w) => w.end > clipStartSec + 0.02 && w.start < clipEndSec - 0.02)
    .map((w) => ({
      word: w.word,
      start: Number(Math.max(0, w.start - clipStartSec).toFixed(3)),
      end: Number(Math.min(clipDuration, Math.max(w.start - clipStartSec + 0.05, w.end - clipStartSec)).toFixed(3)),
    }));
}

interface GroqVerboseResponse {
  text?: string;
  words?: Array<{ word?: string; start?: number; end?: number }>;
  segments?: Array<{ text?: string; start?: number; end?: number }>;
}

/**
 * Transcribes each audio chunk with Groq Whisper (`whisper-large-v3-turbo`, `verbose_json`,
 * `timestamp_granularities: ["word", "segment"]`) and merges all timestamps with exact `offsetSec`.
 */
export async function transcribeAudioChunks(
  chunks: AudioChunkInfo[],
  onChunkProgress?: (completedChunks: number, totalChunks: number) => Promise<void>
): Promise<TranscriptData> {
  if (!isGroqConfigured()) {
    throw new Error(
      'GROQ_API_KEY is not configured. Please set a valid GROQ_API_KEY in your .env file.'
    );
  }

  const groq = new Groq({ apiKey: env.GROQ_API_KEY.trim() });
  const rawResults: RawChunkTranscript[] = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i]!;

    const response = (await groq.audio.transcriptions.create({
      file: fs.createReadStream(chunk.filePath),
      model: 'whisper-large-v3-turbo',
      response_format: 'verbose_json',
      timestamp_granularities: ['word', 'segment'],
    })) as unknown as GroqVerboseResponse;

    const rawWords = Array.isArray(response.words) ? response.words : [];
    const rawSegments = Array.isArray(response.segments) ? response.segments : [];

    const words: CaptionWord[] = rawWords
      .filter((w) => typeof w.word === 'string' && w.word.trim().length > 0)
      .map((w) => ({
        word: w.word!.trim(),
        start: typeof w.start === 'number' ? w.start : 0,
        end: typeof w.end === 'number' ? w.end : typeof w.start === 'number' ? w.start + 0.25 : 0.25,
      }));

    const segments: TranscriptSegment[] = rawSegments
      .filter((s) => typeof s.text === 'string' && s.text.trim().length > 0)
      .map((s) => ({
        text: s.text!.trim(),
        start: typeof s.start === 'number' ? s.start : 0,
        end: typeof s.end === 'number' ? s.end : typeof s.start === 'number' ? s.start + 2 : 2,
      }));

    // Fallback if Whisper returned text + segments without word array
    if (words.length === 0 && segments.length > 0) {
      for (const seg of segments) {
        const tokens = seg.text.split(/\s+/).filter(Boolean);
        if (tokens.length === 0) continue;
        const segDur = Math.max(0.5, seg.end - seg.start);
        const wordDur = segDur / tokens.length;
        tokens.forEach((tok, idx) => {
          words.push({
            word: tok,
            start: Number((seg.start + idx * wordDur).toFixed(3)),
            end: Number((seg.start + (idx + 1) * wordDur).toFixed(3)),
          });
        });
      }
    }

    rawResults.push({
      offsetSec: chunk.offsetSec,
      words,
      segments,
    });

    if (onChunkProgress) {
      await onChunkProgress(i + 1, chunks.length);
    }
  }

  return mergeChunkTranscripts(rawResults);
}
