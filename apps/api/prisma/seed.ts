import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { PrismaClient, FramingMode } from '@prisma/client';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootEnv = path.resolve(__dirname, '../../../.env');
const apiEnv = path.resolve(__dirname, '../.env');
if (fs.existsSync(rootEnv)) {
  dotenv.config({ path: rootEnv });
} else if (fs.existsSync(apiEnv)) {
  dotenv.config({ path: apiEnv });
} else {
  dotenv.config();
}

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding default AppSetting and LayoutPresets...');

  await prisma.appSetting.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      exportBaseDir: './exports',
      defaultShortCount: 12,
      defaultMinSec: 25,
      defaultMaxSec: 58,
      ffmpegConcurrency: 2,
      keepSourceVideo: true,
    },
  });

  const presets = [
    {
      name: 'Center Talking Head',
      framingMode: FramingMode.CENTER_CROP,
      cropConfigJson: undefined,
      captionColor: '&H0000FFFF', // Yellow
      captionFontSize: 74,
      captionMarginV: 380,
      showHookBanner: true,
      isDefault: true,
    },
    {
      name: 'Split-Screen Streamer',
      framingMode: FramingMode.SPLIT_SCREEN,
      cropConfigJson: {
        cam: { x: 0.0, y: 0.0, w: 0.28, h: 0.35 },
        main: { x: 0.15, y: 0.0, w: 0.7, h: 1.0 },
      },
      captionColor: '&H0000FF00', // Neon Green
      captionFontSize: 70,
      captionMarginV: 420,
      showHookBanner: true,
      isDefault: false,
    },
    {
      name: 'Blurred Full Frame',
      framingMode: FramingMode.BLUR_FIT,
      cropConfigJson: undefined,
      captionColor: '&H0000A5FF', // Orange-Gold
      captionFontSize: 72,
      captionMarginV: 360,
      showHookBanner: true,
      isDefault: false,
    },
  ];

  for (const preset of presets) {
    await prisma.layoutPreset.upsert({
      where: { name: preset.name },
      update: {
        framingMode: preset.framingMode,
        cropConfigJson: preset.cropConfigJson,
        captionColor: preset.captionColor,
        captionFontSize: preset.captionFontSize,
        captionMarginV: preset.captionMarginV,
        showHookBanner: preset.showHookBanner,
      },
      create: preset,
    });
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((err) => {
    console.error('Error seeding database:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
