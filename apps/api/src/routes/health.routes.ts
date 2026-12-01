import fs from 'node:fs/promises';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { DiskStorageInfo, HealthResponse } from '@clip-batch/shared';
import { env, geminiKeyRotator, isGroqConfigured } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { checkBinaryAvailable } from '../utils/process.js';

async function inspectDiskStorage(targetDir: string): Promise<DiskStorageInfo | undefined> {
  try {
    const resolved = path.resolve(targetDir);
    const rootParsed = path.parse(resolved).root || 'C:\\';
    const driveLabel = rootParsed.replace(/[\\/]+$/, '') || 'Local Disk';

    const stats = await fs.statfs(resolved);
    const blockSize = Number(stats.bsize);
    const totalBytes = Number(stats.blocks) * blockSize;
    const freeBytes = Number(stats.bavail) * blockSize;
    const usedBytes = Math.max(0, totalBytes - freeBytes);

    const GB = 1024 * 1024 * 1024;
    const freeGb = Number((freeBytes / GB).toFixed(1));
    const totalGb = Number((totalBytes / GB).toFixed(1));
    const usedPercent =
      totalBytes > 0 ? Math.min(100, Math.round((usedBytes / totalBytes) * 100)) : 0;

    return {
      driveLabel,
      totalBytes,
      freeBytes,
      usedBytes,
      freeGb,
      totalGb,
      usedPercent,
    };
  } catch {
    return undefined;
  }
}

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/health', async (_request, reply) => {
    let dbOk = false;
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbOk = true;
    } catch {
      dbOk = false;
    }

    let exportDirToCheck = env.EXPORT_DIR_ABS;
    if (dbOk) {
      try {
        const setting = await prisma.appSetting.findUnique({ where: { id: 'default' } });
        if (setting?.exportBaseDir) {
          exportDirToCheck = path.isAbsolute(setting.exportBaseDir)
            ? setting.exportBaseDir
            : path.resolve(env.API_ROOT, setting.exportBaseDir);
        }
      } catch {
        // Fallback to env.EXPORT_DIR_ABS
      }
    }

    let exportDirWritable = false;
    try {
      await fs.mkdir(exportDirToCheck, { recursive: true });
      const probeFile = path.join(exportDirToCheck, `.write_probe_${Date.now()}`);
      await fs.writeFile(probeFile, 'ok', 'utf8');
      await fs.unlink(probeFile);
      exportDirWritable = true;
    } catch {
      exportDirWritable = false;
    }

    const [ffmpeg, ffprobe, ytdlp, storage] = await Promise.all([
      checkBinaryAvailable('ffmpeg'),
      checkBinaryAvailable('ffprobe'),
      checkBinaryAvailable('yt-dlp'),
      inspectDiskStorage(exportDirToCheck),
    ]);

    const response: HealthResponse = {
      ok: dbOk && exportDirWritable,
      db: dbOk,
      binaries: {
        ffmpeg,
        ffprobe,
        ytdlp,
      },
      keys: {
        geminiCount: geminiKeyRotator.count,
        groqConfigured: isGroqConfigured(),
      },
      exportDirWritable,
      storage,
    };

    return reply.send(response);
  });
}
