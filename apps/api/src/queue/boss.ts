import PgBoss from 'pg-boss';
import { env } from '../config/env.js';

export const QUEUE_NAMES = {
  INGEST_VIDEO: 'ingest-video',
  ANALYZE_MOMENTS: 'analyze-moments',
  RENDER_CLIP: 'render-clip',
} as const;

export interface IngestVideoJobPayload {
  videoId: string;
}

export interface AnalyzeMomentsJobPayload {
  videoId: string;
}

export interface RenderClipJobPayload {
  clipId: string;
}

let bossInstance: PgBoss | null = null;
let isStarted = false;

export function getBoss(): PgBoss {
  if (!bossInstance) {
    bossInstance = new PgBoss({
      connectionString: env.DATABASE_URL,
      retryLimit: 1,
      retryDelay: 5,
      archiveCompletedAfterSeconds: 60 * 60 * 24,
      deleteAfterDays: 7,
    });

    bossInstance.on('error', (err) => {
      console.error('[pg-boss] error:', err.message);
    });
  }
  return bossInstance;
}

export async function startBoss(registerWorkersFn?: (boss: PgBoss) => Promise<void>): Promise<PgBoss | null> {
  try {
    const boss = getBoss();
    if (!isStarted) {
      await boss.start();
      isStarted = true;
      await boss.createQueue(QUEUE_NAMES.INGEST_VIDEO);
      await boss.createQueue(QUEUE_NAMES.ANALYZE_MOMENTS);
      await boss.createQueue(QUEUE_NAMES.RENDER_CLIP);

      if (registerWorkersFn) {
        await registerWorkersFn(boss);
      }
      console.log('[pg-boss] Queue manager started and queues registered.');
    }
    return boss;
  } catch (err) {
    console.warn(
      '[pg-boss] Could not start pg-boss (database may be offline or migrating):',
      err instanceof Error ? err.message : String(err)
    );
    return null;
  }
}

export async function stopBoss(): Promise<void> {
  if (bossInstance && isStarted) {
    try {
      await bossInstance.stop({ graceful: true, timeout: 5000 });
    } catch (err) {
      console.warn('[pg-boss] Error stopping queue manager:', err);
    } finally {
      isStarted = false;
    }
  }
}

export async function enqueueIngestVideo(videoId: string): Promise<string | null> {
  const boss = getBoss();
  if (!isStarted) {
    await startBoss();
  }
  return boss.send(QUEUE_NAMES.INGEST_VIDEO, { videoId } satisfies IngestVideoJobPayload);
}

export async function enqueueAnalyzeMoments(videoId: string): Promise<string | null> {
  const boss = getBoss();
  if (!isStarted) {
    await startBoss();
  }
  return boss.send(QUEUE_NAMES.ANALYZE_MOMENTS, { videoId } satisfies AnalyzeMomentsJobPayload);
}

export async function enqueueRenderClip(clipId: string): Promise<string | null> {
  const boss = getBoss();
  if (!isStarted) {
    await startBoss();
  }
  return boss.send(QUEUE_NAMES.RENDER_CLIP, { clipId } satisfies RenderClipJobPayload);
}
