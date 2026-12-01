import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import archiver from 'archiver';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import {
  CreateVideoRequestSchema,
  extractYouTubeId,
  type CaptionWord,
  type ShortClipDto,
  type SourceVideoDetailDto,
  type SourceVideoListItemDto,
} from '@clip-batch/shared';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { enqueueIngestVideo } from '../queue/boss.js';
import { assertPathInsideBase, slugify } from '../utils/paths.js';
import { serializePreset } from './presets.routes.js';
import { getOrCreateAppSettings, resolveExportBaseDir } from './settings.routes.js';

export function serializeClip(clip: {
  id: string;
  sourceVideoId: string;
  rank: number;
  viralityScore: number;
  reason: string | null;
  startSec: number;
  endSec: number;
  durationSec: number;
  framingMode: ShortClipDto['framingMode'];
  hookHeadline: string | null;
  ytTitle: string;
  ytDescription: string;
  ytHashtags: string[];
  captionWordsJson: Prisma.JsonValue | null;
  status: ShortClipDto['status'];
  errorMessage: string | null;
  outputFilePath: string | null;
  metadataFilePath: string | null;
  thumbnailPath: string | null;
  uploadedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): ShortClipDto {
  const cleanOutputRel = clip.outputFilePath
    ? clip.outputFilePath.replace(/\\/g, '/').replace(/^\/+/, '')
    : null;
  const cleanThumbRel = clip.thumbnailPath
    ? clip.thumbnailPath.replace(/\\/g, '/').replace(/^\/+/, '')
    : null;

  const cacheBuster = `?v=${clip.updatedAt.getTime()}`;

  return {
    id: clip.id,
    sourceVideoId: clip.sourceVideoId,
    rank: clip.rank,
    viralityScore: clip.viralityScore,
    reason: clip.reason,
    startSec: clip.startSec,
    endSec: clip.endSec,
    durationSec: clip.durationSec,
    framingMode: clip.framingMode,
    hookHeadline: clip.hookHeadline,
    ytTitle: clip.ytTitle,
    ytDescription: clip.ytDescription,
    ytHashtags: clip.ytHashtags,
    captionWordsJson: (clip.captionWordsJson as CaptionWord[] | null) ?? null,
    status: clip.status,
    errorMessage: clip.errorMessage,
    outputFilePath: clip.outputFilePath,
    metadataFilePath: clip.metadataFilePath,
    thumbnailPath: clip.thumbnailPath,
    videoUrl: cleanOutputRel ? `/media/exports/${encodeURI(cleanOutputRel)}${cacheBuster}` : null,
    thumbnailUrl: cleanThumbRel ? `/media/thumbs/${encodeURI(cleanThumbRel)}${cacheBuster}` : null,
    uploadedAt: clip.uploadedAt ? clip.uploadedAt.toISOString() : null,
    createdAt: clip.createdAt.toISOString(),
    updatedAt: clip.updatedAt.toISOString(),
  };
}

export async function videosRoutes(app: FastifyInstance): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.get('/api/videos', async (_request, reply) => {
    const videos = await prisma.sourceVideo.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        layoutPreset: true,
        clips: {
          select: {
            status: true,
          },
        },
      },
    });

    const items: SourceVideoListItemDto[] = videos.map((v) => {
      const totalClips = v.clips.length;
      const readyClips = v.clips.filter(
        (c) => c.status === 'READY' || c.status === 'UPLOADED'
      ).length;
      const uploadedClips = v.clips.filter((c) => c.status === 'UPLOADED').length;
      const failedClips = v.clips.filter((c) => c.status === 'FAILED').length;

      return {
        id: v.id,
        youtubeUrl: v.youtubeUrl,
        youtubeId: v.youtubeId,
        title: v.title,
        channelName: v.channelName,
        durationSec: v.durationSec,
        thumbnailUrl: v.thumbnailUrl,
        requestedCount: v.requestedCount,
        minClipSec: v.minClipSec,
        maxClipSec: v.maxClipSec,
        layoutPresetId: v.layoutPresetId,
        layoutPreset: v.layoutPreset ? serializePreset(v.layoutPreset) : null,
        status: v.status,
        progress: v.progress,
        errorMessage: v.errorMessage,
        exportDirPath: v.exportDirPath,
        createdAt: v.createdAt.toISOString(),
        updatedAt: v.updatedAt.toISOString(),
        totalClips,
        readyClips,
        uploadedClips,
        failedClips,
      };
    });

    return reply.send(items);
  });

  typedApp.post(
    '/api/videos',
    {
      schema: {
        body: CreateVideoRequestSchema,
      },
    },
    async (request, reply) => {
      const {
        youtubeUrl,
        requestedCount,
        minClipSec,
        maxClipSec,
        layoutPresetId,
        framingMode,
      } = request.body;
      const youtubeId = extractYouTubeId(youtubeUrl);
      if (!youtubeId) {
        return reply.status(400).send({ error: 'Invalid YouTube URL' });
      }

      let resolvedPresetId = layoutPresetId ?? null;
      if (!resolvedPresetId && framingMode) {
        const matchedByMode = await prisma.layoutPreset.findFirst({
          where: { framingMode },
        });
        if (matchedByMode) {
          resolvedPresetId = matchedByMode.id;
        }
      }
      if (!resolvedPresetId) {
        const defaultPreset = await prisma.layoutPreset.findFirst({
          where: { isDefault: true },
        });
        if (defaultPreset) {
          resolvedPresetId = defaultPreset.id;
        }
      }

      const created = await prisma.sourceVideo.create({
        data: {
          youtubeUrl: youtubeUrl.trim(),
          youtubeId,
          thumbnailUrl: `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`,
          requestedCount,
          minClipSec,
          maxClipSec,
          layoutPresetId: resolvedPresetId,
          status: 'QUEUED',
          progress: 0,
        },
        include: {
          layoutPreset: true,
        },
      });

      await enqueueIngestVideo(created.id);

      const responseItem: SourceVideoListItemDto = {
        id: created.id,
        youtubeUrl: created.youtubeUrl,
        youtubeId: created.youtubeId,
        title: created.title,
        channelName: created.channelName,
        durationSec: created.durationSec,
        thumbnailUrl: created.thumbnailUrl,
        requestedCount: created.requestedCount,
        minClipSec: created.minClipSec,
        maxClipSec: created.maxClipSec,
        layoutPresetId: created.layoutPresetId,
        layoutPreset: created.layoutPreset ? serializePreset(created.layoutPreset) : null,
        status: created.status,
        progress: created.progress,
        errorMessage: created.errorMessage,
        exportDirPath: created.exportDirPath,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
        totalClips: 0,
        readyClips: 0,
        uploadedClips: 0,
        failedClips: 0,
      };

      return reply.status(201).send(responseItem);
    }
  );

  typedApp.get(
    '/api/videos/:id',
    {
      schema: {
        params: z.object({ id: z.string().min(1) }),
      },
    },
    async (request, reply) => {
      const { id } = request.params;
      const video = await prisma.sourceVideo.findUnique({
        where: { id },
        include: {
          layoutPreset: true,
          clips: {
            orderBy: { rank: 'asc' },
          },
        },
      });

      if (!video) {
        return reply.status(404).send({ error: 'Source video not found' });
      }

      const totalClips = video.clips.length;
      const readyClips = video.clips.filter(
        (c) => c.status === 'READY' || c.status === 'UPLOADED'
      ).length;
      const uploadedClips = video.clips.filter((c) => c.status === 'UPLOADED').length;
      const failedClips = video.clips.filter((c) => c.status === 'FAILED').length;

      const detail: SourceVideoDetailDto = {
        id: video.id,
        youtubeUrl: video.youtubeUrl,
        youtubeId: video.youtubeId,
        title: video.title,
        channelName: video.channelName,
        durationSec: video.durationSec,
        thumbnailUrl: video.thumbnailUrl,
        requestedCount: video.requestedCount,
        minClipSec: video.minClipSec,
        maxClipSec: video.maxClipSec,
        layoutPresetId: video.layoutPresetId,
        layoutPreset: video.layoutPreset ? serializePreset(video.layoutPreset) : null,
        status: video.status,
        progress: video.progress,
        errorMessage: video.errorMessage,
        sourceFilePath: video.sourceFilePath,
        exportDirPath: video.exportDirPath,
        createdAt: video.createdAt.toISOString(),
        updatedAt: video.updatedAt.toISOString(),
        totalClips,
        readyClips,
        uploadedClips,
        failedClips,
        clips: video.clips.map(serializeClip),
      };

      return reply.send(detail);
    }
  );

  typedApp.delete(
    '/api/videos/:id',
    {
      schema: {
        params: z.object({ id: z.string().min(1) }),
        querystring: z.object({
          deleteFiles: z.enum(['true', 'false']).optional(),
        }),
      },
    },
    async (request, reply) => {
      const { id } = request.params;
      const shouldDeleteFiles = request.query.deleteFiles !== 'false';

      const video = await prisma.sourceVideo.findUnique({
        where: { id },
        include: { clips: true },
      });

      if (!video) {
        return reply.status(404).send({ error: 'Source video not found' });
      }

      if (shouldDeleteFiles) {
        const setting = await getOrCreateAppSettings();
        const exportBaseAbs = resolveExportBaseDir(setting.exportBaseDir);

        if (video.exportDirPath) {
          try {
            const targetExportDir = path.isAbsolute(video.exportDirPath)
              ? video.exportDirPath
              : path.resolve(exportBaseAbs, video.exportDirPath);
            const safeDir = assertPathInsideBase(targetExportDir, exportBaseAbs);
            await fsPromises.rm(safeDir, { recursive: true, force: true });
          } catch {
            // Ignore cleanup failure
          }
        }

        if (video.sourceFilePath) {
          try {
            await fsPromises.rm(video.sourceFilePath, { force: true });
          } catch {
            // Ignore cleanup failure
          }
        }

        for (const clip of video.clips) {
          if (clip.thumbnailPath) {
            const thumbAbs = path.resolve(env.THUMBS_DIR_ABS, clip.thumbnailPath);
            await fsPromises.rm(thumbAbs, { force: true }).catch(() => {});
          }
        }
      }

      await prisma.sourceVideo.delete({ where: { id } });
      return reply.send({ ok: true });
    }
  );

  typedApp.post(
    '/api/videos/:id/open-folder',
    {
      schema: {
        params: z.object({ id: z.string().min(1) }),
      },
    },
    async (request, reply) => {
      const { id } = request.params;
      const video = await prisma.sourceVideo.findUnique({ where: { id } });
      if (!video) {
        return reply.status(404).send({ error: 'Source video not found' });
      }

      const setting = await getOrCreateAppSettings();
      const exportBaseAbs = resolveExportBaseDir(setting.exportBaseDir);

      const candidateDir = video.exportDirPath
        ? path.isAbsolute(video.exportDirPath)
          ? video.exportDirPath
          : path.resolve(exportBaseAbs, video.exportDirPath)
        : exportBaseAbs;

      let safeDir: string;
      try {
        safeDir = assertPathInsideBase(candidateDir, exportBaseAbs);
      } catch (err) {
        return reply.status(403).send({
          error: err instanceof Error ? err.message : 'Invalid export folder path',
        });
      }

      await fsPromises.mkdir(safeDir, { recursive: true });

      const platform = process.platform;
      const opener =
        platform === 'win32' ? 'explorer' : platform === 'darwin' ? 'open' : 'xdg-open';

      const child = spawn(opener, [safeDir], {
        detached: true,
        stdio: 'ignore',
        windowsHide: false,
      });
      child.unref();

      return reply.send({ ok: true, path: safeDir });
    }
  );

  typedApp.get(
    '/api/videos/:id/download-zip',
    {
      schema: {
        params: z.object({ id: z.string().min(1) }),
      },
    },
    async (request, reply) => {
      const { id } = request.params;
      const video = await prisma.sourceVideo.findUnique({
        where: { id },
        include: {
          clips: {
            where: {
              status: { in: ['READY', 'UPLOADED'] },
            },
            orderBy: { rank: 'asc' },
          },
        },
      });

      if (!video) {
        return reply.status(404).send({ error: 'Source video not found' });
      }

      const setting = await getOrCreateAppSettings();
      const exportBaseAbs = resolveExportBaseDir(setting.exportBaseDir);

      const zipSlug = slugify(video.title || video.youtubeId);
      const zipFilename = `${zipSlug}_shorts.zip`;

      reply.raw.writeHead(200, {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${zipFilename}"`,
      });

      const archive = archiver('zip', { zlib: { level: 5 } });
      archive.on('error', (err) => {
        console.error('[archiver] error:', err);
        reply.raw.destroy(err);
      });

      archive.pipe(reply.raw);

      for (const clip of video.clips) {
        if (clip.outputFilePath) {
          const mp4Abs = path.resolve(exportBaseAbs, clip.outputFilePath);
          if (fs.existsSync(mp4Abs)) {
            archive.file(mp4Abs, { name: path.basename(mp4Abs) });
          }
        }
        if (clip.metadataFilePath) {
          const txtAbs = path.resolve(exportBaseAbs, clip.metadataFilePath);
          if (fs.existsSync(txtAbs)) {
            archive.file(txtAbs, { name: path.basename(txtAbs) });
          }
        }
      }

      if (video.exportDirPath) {
        const exportDirAbs = path.isAbsolute(video.exportDirPath)
          ? video.exportDirPath
          : path.resolve(exportBaseAbs, video.exportDirPath);
        const manifestAbs = path.join(exportDirAbs, 'manifest.json');
        if (fs.existsSync(manifestAbs)) {
          archive.file(manifestAbs, { name: 'manifest.json' });
        }
      }

      await archive.finalize();
      return reply;
    }
  );
}
