import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const apiRoot = path.resolve(__dirname, '../..');
const repoRoot = path.resolve(apiRoot, '../..');

// Load .env from repo root or apps/api
const rootEnvPath = path.join(repoRoot, '.env');
const apiEnvPath = path.join(apiRoot, '.env');
if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
} else if (fs.existsSync(apiEnvPath)) {
  dotenv.config({ path: apiEnvPath });
} else {
  dotenv.config();
}

const EnvSchema = z.object({
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://postgres:postgres@localhost:5432/clipbatch?schema=public'),
  PORT: z.coerce.number().int().positive().default(4000),
  HOST: z.string().default('0.0.0.0'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  GEMINI_API_KEYS: z.string().default(''),
  GROQ_API_KEY: z.string().default(''),
  WORK_DIR: z.string().default('./storage'),
  EXPORT_DIR: z.string().default('./exports'),
  FFMPEG_CONCURRENCY: z.coerce.number().int().min(1).max(8).default(2),
  FFMPEG_PATH: z.string().optional().default(''),
  FFPROBE_PATH: z.string().optional().default(''),
  YTDLP_PATH: z.string().optional().default(''),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const rawEnv = parsed.data;

if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = rawEnv.DATABASE_URL;
}

function resolveAppDir(dirPath: string): string {
  if (path.isAbsolute(dirPath)) return dirPath;
  return path.resolve(apiRoot, dirPath);
}

export const env = {
  ...rawEnv,
  API_ROOT: apiRoot,
  REPO_ROOT: repoRoot,
  WORK_DIR_ABS: resolveAppDir(rawEnv.WORK_DIR),
  EXPORT_DIR_ABS: resolveAppDir(rawEnv.EXPORT_DIR),
  SOURCES_DIR_ABS: path.join(resolveAppDir(rawEnv.WORK_DIR), 'sources'),
  AUDIO_DIR_ABS: path.join(resolveAppDir(rawEnv.WORK_DIR), 'audio'),
  CAPTIONS_DIR_ABS: path.join(resolveAppDir(rawEnv.WORK_DIR), 'captions'),
  THUMBS_DIR_ABS: path.join(resolveAppDir(rawEnv.WORK_DIR), 'thumbs'),
};

export function ensureStorageDirectories(): void {
  const dirs = [
    env.WORK_DIR_ABS,
    env.EXPORT_DIR_ABS,
    env.SOURCES_DIR_ABS,
    env.AUDIO_DIR_ABS,
    env.CAPTIONS_DIR_ABS,
    env.THUMBS_DIR_ABS,
  ];
  for (const dir of dirs) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export class GeminiKeyRotator {
  private keys: string[];
  private currentIndex = 0;

  constructor(rawKeys: string) {
    this.keys = rawKeys
      .split(',')
      .map((k) => k.trim())
      .filter((k) => k.length > 0 && !k.startsWith('your_gemini_key'));
  }

  public get count(): number {
    return this.keys.length;
  }

  public hasKeys(): boolean {
    return this.keys.length > 0;
  }

  public nextKey(): string {
    if (this.keys.length === 0) {
      throw new Error(
        'No valid GEMINI_API_KEYS configured. Set GEMINI_API_KEYS in your .env file.'
      );
    }
    const key = this.keys[this.currentIndex % this.keys.length]!;
    this.currentIndex = (this.currentIndex + 1) % this.keys.length;
    return key;
  }

  /**
   * Executes an async operation across available Gemini keys with round-robin rotation
   * and automatic retry on 429 / quota / rate-limit errors.
   */
  public async executeWithRetry<T>(operation: (apiKey: string) => Promise<T>): Promise<T> {
    if (this.keys.length === 0) {
      throw new Error(
        'No valid GEMINI_API_KEYS configured. Please add at least one Gemini API key to .env.'
      );
    }

    const maxAttempts = Math.max(this.keys.length * 2, 3);
    let lastError: unknown;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const apiKey = this.nextKey();
      try {
        return await operation(apiKey);
      } catch (err: unknown) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const status = (err as { status?: number })?.status;
        const isQuotaOrRateLimit =
          status === 429 ||
          status === 503 ||
          /429|quota|rate limit|resource_exhausted|too many requests|overloaded/i.test(msg);

        if (!isQuotaOrRateLimit || attempt === maxAttempts - 1) {
          throw err;
        }
        // Brief backoff before trying the next key in rotation
        await new Promise((r) => setTimeout(r, 750 * (attempt + 1)));
      }
    }

    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }
}

export const geminiKeyRotator = new GeminiKeyRotator(env.GEMINI_API_KEYS);

export function isGroqConfigured(): boolean {
  const key = env.GROQ_API_KEY.trim();
  return key.length > 0 && !key.startsWith('your_groq_api_key');
}
