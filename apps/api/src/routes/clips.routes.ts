import fsPromises from 'node:fs/promises';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { UpdateClipRequestSchema, type TranscriptData } from '@clip-batch/shared';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { enqueueRenderClip } from '../queue/boss.js';
import { serializeClip } from './videos.routes.js';
import { getOrCreateAppSettings, resolveExportBaseDir } from './settings.routes.js';

export async function clipsRoutes(app: FastifyInstance): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.patch(
    '/api/clips/:clipId',
    {
      schema: {
        params: z.object({ clipId: z.string().min(1) }),
        body: UpdateClipRequestSchema,
      },
    },
    async (request, reply) => {
      const { clipId } = request.params;
      const body = request.body;

      const existing = await prisma.shortClip.findUnique({
        where: { id: clipId },
        include: { sourceVideo: true },
      });

      if (!existing) {
        return reply.status(404).send({ error: 'Short clip not found' });
      }

      const nextStartSec = body.startSec ?? existing.startSec;
      const maxVideoDuration = existing.sourceVideo.durationSec ?? Number.MAX_SAFE_INTEGER;
      const nextEndSec = Math.min(body.endSec ?? existing.endSec, maxVideoDuration);

      if (nextEndSec - nextStartSec < 5) {
        return reply.status(400).send({
          error: 'Clip duration (endSec - startSec) must be at least 5 seconds',
        });
      }

      const boundsChanged =
        body.startSec !== undefined &&
        Math.abs(body.startSec - existing.startSec) > 0.05 ||
        body.endSec !== undefined &&
        Math.abs(body.endSec - existing.endSec) > 0.05;

      // If start/end bounds changed and user didn't explicitly supply new captionWordsJson,
      // re-slice caption words from the source video's transcriptJson relative to new startSec
      let nextCaptionWordsJson: Prisma.InputJsonValue | undefined;
      if (body.captionWordsJson !== undefined) {
        nextCaptionWordsJson = body.captionWordsJson as unknown as Prisma.InputJsonValue;
      } else if (boundsChanged && existing.sourceVideo.transcriptJson) {
        const transcript = existing.sourceVideo.transcriptJson as unknown as TranscriptData;
        if (Array.isArray(transcript?.words)) {
          const slicedWords = transcript.words
            .filter((w) => w.end > nextStartSec && w.start < nextEndSec)
            .map((w) => ({
              word: w.word,
              start: Number(Math.max(0, w.start - nextStartSec).toFixed(3)),
              end: Number(Math.min(nextEndSec - nextStartSec, w.end - nextStartSec).toFixed(3)),
            }));
          nextCaptionWordsJson = slicedWords as unknown as Prisma.InputJsonValue;
        }
      }

      const updated = await prisma.shortClip.update({
        where: { id: clipId },
        data: {
          startSec: nextStartSec,
          endSec: nextEndSec,
          durationSec: Number((nextEndSec - nextStartSec).toFixed(2)),
          ...(body.framingMode !== undefined ? { framingMode: body.framingMode } : {}),
          ...(body.hookHeadline !== undefined ? { hookHeadline: body.hookHeadline } : {}),
          ...(body.ytTitle !== undefined ? { ytTitle: body.ytTitle } : {}),
          ...(body.ytDescription !== undefined ? { ytDescription: body.ytDescription } : {}),
          ...(body.ytHashtags !== undefined ? { ytHashtags: body.ytHashtags } : {}),
          ...(nextCaptionWordsJson !== undefined ? { captionWordsJson: nextCaptionWordsJson } : {}),
        },
      });

      return reply.send(serializeClip(updated));
    }
  );

  typedApp.post(
    '/api/clips/:clipId/rerender',
    {
      schema: {
        params: z.object({ clipId: z.string().min(1) }),
      },
    },
    async (request, reply) => {
      const { clipId } = request.params;
      const existing = await prisma.shortClip.findUnique({
        where: { id: clipId },
      });

      if (!existing) {
        return reply.status(404).send({ error: 'Short clip not found' });
      }

      const updated = await prisma.shortClip.update({
        where: { id: clipId },
        data: {
          status: 'PENDING',
          errorMessage: null,
        },
      });

      await prisma.sourceVideo.update({
        where: { id: existing.sourceVideoId },
        data: {
          status: 'RENDERING',
        },
      });

      await enqueueRenderClip(clipId);
      return reply.send(serializeClip(updated));
    }
  );

  typedApp.post(
    '/api/clips/:clipId/toggle-uploaded',
    {
      schema: {
        params: z.object({ clipId: z.string().min(1) }),
      },
    },
    async (request, reply) => {
      const { clipId } = request.params;
      const existing = await prisma.shortClip.findUnique({
        where: { id: clipId },
      });

      if (!existing) {
        return reply.status(404).send({ error: 'Short clip not found' });
      }

      const nextIsUploaded = existing.status !== 'UPLOADED';
      const updated = await prisma.shortClip.update({
        where: { id: clipId },
        data: {
          status: nextIsUploaded ? 'UPLOADED' : 'READY',
          uploadedAt: nextIsUploaded ? new Date() : null,
        },
      });

      return reply.send(serializeClip(updated));
    }
  );

  typedApp.delete(
    '/api/clips/:clipId',
    {
      schema: {
        params: z.object({ clipId: z.string().min(1) }),
      },
    },
    async (request, reply) => {
      const { clipId } = request.params;
      const existing = await prisma.shortClip.findUnique({
        where: { id: clipId },
      });

      if (!existing) {
        return reply.status(404).send({ error: 'Short clip not found' });
      }

      const setting = await getOrCreateAppSettings();
      const exportBaseAbs = resolveExportBaseDir(setting.exportBaseDir);

      if (existing.outputFilePath) {
        const mp4Abs = path.resolve(exportBaseAbs, existing.outputFilePath);
        await fsPromises.rm(mp4Abs, { force: true }).catch(() => {});
      }
      if (existing.metadataFilePath) {
        const txtAbs = path.resolve(exportBaseAbs, existing.metadataFilePath);
        await fsPromises.rm(txtAbs, { force: true }).catch(() => {});
      }
      if (existing.thumbnailPath) {
        const thumbAbs = path.resolve(env.THUMBS_DIR_ABS, existing.thumbnailPath);
        await fsPromises.rm(thumbAbs, { force: true }).catch(() => {});
      }

      await prisma.shortClip.delete({ where: { id: clipId } });
      return reply.send({ ok: true });
    }
  );
}
