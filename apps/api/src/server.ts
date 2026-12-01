import Fastify from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import {
  serializerCompiler,
  validatorCompiler,
} from 'fastify-type-provider-zod';
import { env, ensureStorageDirectories } from './config/env.js';
import { prisma } from './db/prisma.js';
import { startBoss, stopBoss } from './queue/boss.js';
import { registerQueueWorkers } from './queue/workers.js';
import { healthRoutes } from './routes/health.routes.js';
import { settingsRoutes } from './routes/settings.routes.js';
import { presetsRoutes } from './routes/presets.routes.js';
import { videosRoutes } from './routes/videos.routes.js';
import { clipsRoutes } from './routes/clips.routes.js';

export async function buildApp() {
  ensureStorageDirectories();

  const app = Fastify({
    logger: {
      level: 'info',
    },
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(cors, {
    origin: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  });

  // Register static media serving with HTTP 206 Range Requests enabled
  await app.register(fastifyStatic, {
    root: env.EXPORT_DIR_ABS,
    prefix: '/media/exports/',
    acceptRanges: true,
    decorateReply: true,
  });

  await app.register(fastifyStatic, {
    root: env.THUMBS_DIR_ABS,
    prefix: '/media/thumbs/',
    acceptRanges: true,
    decorateReply: false,
  });

  // Register REST routes
  await app.register(healthRoutes);
  await app.register(settingsRoutes);
  await app.register(presetsRoutes);
  await app.register(videosRoutes);
  await app.register(clipsRoutes);

  return app;
}

async function startServer() {
  const app = await buildApp();

  // Start pg-boss queue manager & workers
  await startBoss(registerQueueWorkers);

  const shutdown = async (signal: string) => {
    app.log.info(`Received ${signal}, shutting down gracefully...`);
    await stopBoss();
    await app.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  try {
    await app.listen({ port: env.PORT, host: env.HOST });
    app.log.info(`ClipBatch API server listening on http://localhost:${env.PORT}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

// Only start listening if invoked directly as entrypoint
if (process.env.CLIPBATCH_NO_LISTEN !== 'true') {
  void startServer();
}
