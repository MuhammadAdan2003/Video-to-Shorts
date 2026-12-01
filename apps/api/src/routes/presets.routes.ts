import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import {
  CreatePresetRequestSchema,
  UpdatePresetRequestSchema,
  type LayoutPresetDto,
  type SplitScreenCropConfig,
} from '@clip-batch/shared';
import { prisma } from '../db/prisma.js';

export function serializePreset(preset: {
  id: string;
  name: string;
  framingMode: LayoutPresetDto['framingMode'];
  cropConfigJson: Prisma.JsonValue | null;
  captionColor: string;
  captionFontSize: number;
  captionMarginV: number;
  showHookBanner: boolean;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}): LayoutPresetDto {
  return {
    id: preset.id,
    name: preset.name,
    framingMode: preset.framingMode,
    cropConfigJson: (preset.cropConfigJson as SplitScreenCropConfig | null) ?? null,
    captionColor: preset.captionColor,
    captionFontSize: preset.captionFontSize,
    captionMarginV: preset.captionMarginV,
    showHookBanner: preset.showHookBanner,
    isDefault: preset.isDefault,
    createdAt: preset.createdAt.toISOString(),
    updatedAt: preset.updatedAt.toISOString(),
  };
}

export async function presetsRoutes(app: FastifyInstance): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.get('/api/presets', async (_request, reply) => {
    const presets = await prisma.layoutPreset.findMany({
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
    return reply.send(presets.map(serializePreset));
  });

  typedApp.post(
    '/api/presets',
    {
      schema: {
        body: CreatePresetRequestSchema,
      },
    },
    async (request, reply) => {
      const body = request.body;

      if (body.isDefault) {
        await prisma.layoutPreset.updateMany({
          where: { isDefault: true },
          data: { isDefault: false },
        });
      }

      const created = await prisma.layoutPreset.create({
        data: {
          name: body.name,
          framingMode: body.framingMode,
          cropConfigJson: body.cropConfigJson ? (body.cropConfigJson as Prisma.InputJsonValue) : Prisma.DbNull,
          captionColor: body.captionColor,
          captionFontSize: body.captionFontSize,
          captionMarginV: body.captionMarginV,
          showHookBanner: body.showHookBanner,
          isDefault: body.isDefault,
        },
      });

      return reply.status(201).send(serializePreset(created));
    }
  );

  typedApp.patch(
    '/api/presets/:id',
    {
      schema: {
        params: z.object({ id: z.string().min(1) }),
        body: UpdatePresetRequestSchema,
      },
    },
    async (request, reply) => {
      const { id } = request.params;
      const body = request.body;

      const existing = await prisma.layoutPreset.findUnique({ where: { id } });
      if (!existing) {
        return reply.status(404).send({ error: 'Layout preset not found' });
      }

      if (body.isDefault) {
        await prisma.layoutPreset.updateMany({
          where: { isDefault: true, id: { not: id } },
          data: { isDefault: false },
        });
      }

      const updated = await prisma.layoutPreset.update({
        where: { id },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.framingMode !== undefined ? { framingMode: body.framingMode } : {}),
          ...(body.cropConfigJson !== undefined
            ? {
                cropConfigJson: body.cropConfigJson
                  ? (body.cropConfigJson as Prisma.InputJsonValue)
                  : Prisma.DbNull,
              }
            : {}),
          ...(body.captionColor !== undefined ? { captionColor: body.captionColor } : {}),
          ...(body.captionFontSize !== undefined ? { captionFontSize: body.captionFontSize } : {}),
          ...(body.captionMarginV !== undefined ? { captionMarginV: body.captionMarginV } : {}),
          ...(body.showHookBanner !== undefined ? { showHookBanner: body.showHookBanner } : {}),
          ...(body.isDefault !== undefined ? { isDefault: body.isDefault } : {}),
        },
      });

      return reply.send(serializePreset(updated));
    }
  );

  typedApp.delete(
    '/api/presets/:id',
    {
      schema: {
        params: z.object({ id: z.string().min(1) }),
      },
    },
    async (request, reply) => {
      const { id } = request.params;
      const existing = await prisma.layoutPreset.findUnique({ where: { id } });
      if (!existing) {
        return reply.status(404).send({ error: 'Layout preset not found' });
      }

      await prisma.layoutPreset.delete({ where: { id } });

      if (existing.isDefault) {
        const firstRemaining = await prisma.layoutPreset.findFirst({
          orderBy: { createdAt: 'asc' },
        });
        if (firstRemaining) {
          await prisma.layoutPreset.update({
            where: { id: firstRemaining.id },
            data: { isDefault: true },
          });
        }
      }

      return reply.send({ ok: true });
    }
  );
}
