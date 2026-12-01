import fs from 'node:fs/promises';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { UpdateSettingsRequestSchema } from '@clip-batch/shared';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';

export async function getOrCreateAppSettings() {
  return prisma.appSetting.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      exportBaseDir: env.EXPORT_DIR,
      defaultShortCount: 12,
      defaultMinSec: 25,
      defaultMaxSec: 58,
      ffmpegConcurrency: env.FFMPEG_CONCURRENCY,
      keepSourceVideo: true,
    },
  });
}

export function resolveExportBaseDir(exportBaseDir: string): string {
  if (path.isAbsolute(exportBaseDir)) {
    return path.resolve(exportBaseDir);
  }
  return path.resolve(env.API_ROOT, exportBaseDir);
}

export async function settingsRoutes(app: FastifyInstance): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.get('/api/settings', async (_request, reply) => {
    const setting = await getOrCreateAppSettings();
    return reply.send(setting);
  });

  typedApp.patch(
    '/api/settings',
    {
      schema: {
        body: UpdateSettingsRequestSchema,
      },
    },
    async (request, reply) => {
      const current = await getOrCreateAppSettings();
      const nextMin = request.body.defaultMinSec ?? current.defaultMinSec;
      const nextMax = request.body.defaultMaxSec ?? current.defaultMaxSec;

      if (nextMax < nextMin + 5) {
        return reply.status(400).send({
          error: 'defaultMaxSec must be at least 5 seconds greater than defaultMinSec',
        });
      }

      if (request.body.exportBaseDir) {
        const resolvedDir = resolveExportBaseDir(request.body.exportBaseDir);
        await fs.mkdir(resolvedDir, { recursive: true });
      }

      const updated = await prisma.appSetting.update({
        where: { id: 'default' },
        data: {
          ...(request.body.exportBaseDir !== undefined
            ? { exportBaseDir: request.body.exportBaseDir }
            : {}),
          ...(request.body.defaultShortCount !== undefined
            ? { defaultShortCount: request.body.defaultShortCount }
            : {}),
          ...(request.body.defaultMinSec !== undefined
            ? { defaultMinSec: request.body.defaultMinSec }
            : {}),
          ...(request.body.defaultMaxSec !== undefined
            ? { defaultMaxSec: request.body.defaultMaxSec }
            : {}),
          ...(request.body.ffmpegConcurrency !== undefined
            ? { ffmpegConcurrency: request.body.ffmpegConcurrency }
            : {}),
          ...(request.body.keepSourceVideo !== undefined
            ? { keepSourceVideo: request.body.keepSourceVideo }
            : {}),
        },
      });

      return reply.send(updated);
    }
  );
}
