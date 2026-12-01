import { GoogleGenAI, Type, type Schema } from '@google/genai';
import type { TranscriptData, TranscriptSegment } from '@clip-batch/shared';
import { geminiKeyRotator } from '../config/env.js';
import { formatTimestampMmSs } from '../utils/time.js';

export interface ViralMomentCandidate {
  startSec: number;
  endSec: number;
  viralityScore: number;
  reason: string;
  hookHeadline: string;
  ytTitle: string;
  ytDescription: string;
  ytHashtags: string[];
}

export interface RankedViralClip extends ViralMomentCandidate {
  rank: number;
  durationSec: number;
}

export interface SanitizeClipsOptions {
  videoDurationSec: number;
  requestedCount: number;
  minClipSec?: number;
  maxClipSec?: number;
  maxAllowedOverlapSec?: number;
}

/**
 * Formats transcript segments into compact timestamped lines: `[MM:SS - MM:SS] (startSec..endSec) text`
 * so Gemini can accurately pick exact startSec and endSec boundaries.
 */
export function formatCompactTranscriptForGemini(segments: TranscriptSegment[]): string {
  return segments
    .map(
      (seg) =>
        `[${formatTimestampMmSs(seg.start)} | ${seg.start.toFixed(1)}s-${seg.end.toFixed(1)}s] ${seg.text}`
    )
    .join('\n');
}

/**
 * Post-processes and sanitizes candidate viral moments returned by Gemini:
 * 1. Clamps `startSec` and `endSec` inside `[0, videoDurationSec]`
 * 2. Enforces minimum clip length (`endSec - startSec >= 15`)
 * 3. Sorts by `viralityScore` descending
 * 4. Removes any clip overlapping an already-accepted higher-scoring clip by `> 3s`
 * 5. Caps at `requestedCount` and assigns `rank` `1..N`
 */
export function sanitizeAndRankViralClips(
  candidates: ViralMomentCandidate[],
  options: SanitizeClipsOptions
): RankedViralClip[] {
  const {
    videoDurationSec,
    requestedCount,
    maxClipSec = 60,
    maxAllowedOverlapSec = 3,
  } = options;

  const HardMinLength = 15;
  const effectiveDuration = Math.max(HardMinLength, videoDurationSec);

  const normalized: ViralMomentCandidate[] = [];

  for (const raw of candidates) {
    let start = Number(raw.startSec);
    let end = Number(raw.endSec);
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;

    start = Math.max(0, Math.min(start, effectiveDuration));
    end = Math.max(0, Math.min(end, effectiveDuration));
    if (end < start) {
      [start, end] = [end, start];
    }

    // Cap overly long clips to maxClipSec
    if (end - start > maxClipSec) {
      end = start + maxClipSec;
    }

    if (end - start < HardMinLength) {
      continue;
    }

    const score = Math.max(1, Math.min(100, Math.round(Number(raw.viralityScore) || 80)));
    const defaultTrendyTags = [
      '#Shorts',
      '#Viral',
      '#Trending',
      '#FYP',
      '#YouTubeShorts',
      '#ViralShorts',
      '#MustWatch',
      '#Explore',
    ];
    const rawTags =
      Array.isArray(raw.ytHashtags) && raw.ytHashtags.length > 0
        ? [...raw.ytHashtags, ...defaultTrendyTags]
        : defaultTrendyTags;
    const seenTags = new Set<string>();
    const cleanTags: string[] = [];
    for (const t of rawTags) {
      const formatted = String(t).trim().replace(/^#*/, '#');
      if (formatted.length > 1 && !seenTags.has(formatted.toLowerCase())) {
        seenTags.add(formatted.toLowerCase());
        cleanTags.push(formatted);
      }
    }

    normalized.push({
      startSec: Number(start.toFixed(2)),
      endSec: Number(end.toFixed(2)),
      viralityScore: score,
      reason: (raw.reason || 'High-retention standalone viral moment').trim(),
      hookHeadline: (raw.hookHeadline || raw.ytTitle || 'WATCH THIS').trim().slice(0, 80),
      ytTitle: (raw.ytTitle || 'Viral Short Highlight').trim().slice(0, 100),
      ytDescription: (
        raw.ytDescription ||
        `${(raw.ytTitle || 'Watch this highlight').trim()}\n\n${cleanTags.join(' ')}`
      ).trim(),
      ytHashtags: cleanTags.slice(0, 12),
    });
  }

  // Sort by viralityScore descending before overlap deduplication
  normalized.sort((a, b) => b.viralityScore - a.viralityScore);

  const accepted: ViralMomentCandidate[] = [];

  for (const candidate of normalized) {
    if (accepted.length >= requestedCount) break;

    const hasExcessiveOverlap = accepted.some((existing) => {
      const overlapStart = Math.max(candidate.startSec, existing.startSec);
      const overlapEnd = Math.min(candidate.endSec, existing.endSec);
      const overlapSec = Math.max(0, overlapEnd - overlapStart);
      return overlapSec > maxAllowedOverlapSec;
    });

    if (!hasExcessiveOverlap) {
      accepted.push(candidate);
    }
  }

  return accepted.map((clip, idx) => ({
    ...clip,
    rank: idx + 1,
    durationSec: Number((clip.endSec - clip.startSec).toFixed(2)),
  }));
}

const VIRAL_CLIPS_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    clips: {
      type: Type.ARRAY,
      description: 'List of non-overlapping viral short-form video moments.',
      items: {
        type: Type.OBJECT,
        properties: {
          startSec: {
            type: Type.NUMBER,
            description: 'Exact clip start timestamp in seconds.',
          },
          endSec: {
            type: Type.NUMBER,
            description: 'Exact clip end timestamp in seconds.',
          },
          viralityScore: {
            type: Type.INTEGER,
            description: 'Predicted YouTube Shorts virality and retention score from 1 to 100.',
          },
          reason: {
            type: Type.STRING,
            description: '1-sentence explanation of why this moment has strong viral potential.',
          },
          hookHeadline: {
            type: Type.STRING,
            description: 'Short 3 to 6 word punchy on-screen hook banner headline.',
          },
          ytTitle: {
            type: Type.STRING,
            description: 'High-CTR YouTube Shorts title (max 90 chars).',
          },
          ytDescription: {
            type: Type.STRING,
            description: 'Engaging YouTube Shorts description (2-3 sentences).',
          },
          ytHashtags: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '5 to 8 relevant hashtags including #Shorts.',
          },
        },
        required: [
          'startSec',
          'endSec',
          'viralityScore',
          'reason',
          'hookHeadline',
          'ytTitle',
          'ytDescription',
          'ytHashtags',
        ],
      },
    },
  },
  required: ['clips'],
};

/**
 * Calls Gemini `gemini-2.5-flash` via `GeminiKeyRotator` to select the top 10–15 non-overlapping
 * viral moments from the transcript, then validates and ranks them.
 */
export async function analyzeViralMomentsWithGemini(params: {
  videoTitle: string;
  channelName: string;
  videoDurationSec: number;
  requestedCount: number;
  minClipSec: number;
  maxClipSec: number;
  transcript: TranscriptData;
}): Promise<RankedViralClip[]> {
  const {
    videoTitle,
    channelName,
    videoDurationSec,
    requestedCount,
    minClipSec,
    maxClipSec,
    transcript,
  } = params;

  const compactLines = formatCompactTranscriptForGemini(transcript.segments);
  if (!compactLines.trim()) {
    throw new Error('Transcript contains no spoken segments to analyze.');
  }

  const prompt = `You are an elite YouTube Shorts producer and viral content strategist.
Analyze the following timestamped transcript for the video "${videoTitle}" by "${channelName}" (Total duration: ${videoDurationSec.toFixed(1)} seconds).

Select the TOP ${requestedCount} most viral, high-retention, self-contained moments for YouTube Shorts.

STRICT RULES:
1. Return ${requestedCount} clips (or as many non-overlapping clips as the video length allows).
2. Every clip MUST have duration (endSec - startSec) between ${minClipSec} seconds and ${maxClipSec} seconds (and NEVER less than 15 seconds).
3. Clips MUST NOT overlap with each other.
4. Every clip must start with a strong spoken hook and end on a natural sentence completion within [0, ${videoDurationSec.toFixed(1)}].
5. Provide a punchy 3-6 word hookHeadline for the top banner, a high-CTR ytTitle, an engaging ytDescription, and 5-8 ytHashtags.

TIMESTAMPED TRANSCRIPT:
${compactLines}`;

  const rawCandidates = await geminiKeyRotator.executeWithRetry(async (apiKey) => {
    const ai = new GoogleGenAI({ apiKey, apiVersion: 'v1beta' });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: VIRAL_CLIPS_RESPONSE_SCHEMA,
        temperature: 0.3,
      },
    });

    const text = response.text;
    if (!text) {
      throw new Error('Gemini returned an empty response.');
    }

    const parsed = JSON.parse(text) as { clips?: ViralMomentCandidate[] };
    if (!Array.isArray(parsed.clips)) {
      throw new Error('Gemini response JSON did not contain a valid clips array.');
    }
    return parsed.clips;
  });

  return sanitizeAndRankViralClips(rawCandidates, {
    videoDurationSec,
    requestedCount,
    minClipSec,
    maxClipSec,
    maxAllowedOverlapSec: 3,
  });
}
