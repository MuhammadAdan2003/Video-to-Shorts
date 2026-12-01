import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.js';

export interface SpawnOptions {
  cwd?: string;
  timeoutMs?: number;
  env?: NodeJS.ProcessEnv;
  onStderrLine?: (line: string) => void;
  onStdoutLine?: (line: string) => void;
}

export interface SpawnResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

/**
 * Resolves binary name or explicit override path (`ffmpeg`, `ffprobe`, `yt-dlp`).
 * Checks `.env` overrides, local `apps/api/bin/` directory, and system PATH.
 */
export function resolveBinaryCommand(binary: 'ffmpeg' | 'ffprobe' | 'yt-dlp'): string {
  if (binary === 'ffmpeg' && env.FFMPEG_PATH) return env.FFMPEG_PATH;
  if (binary === 'ffprobe' && env.FFPROBE_PATH) return env.FFPROBE_PATH;
  if (binary === 'yt-dlp' && env.YTDLP_PATH) return env.YTDLP_PATH;

  const isWin = process.platform === 'win32';
  const exeName = isWin ? `${binary}.exe` : binary;
  const localBinCandidate = path.join(env.API_ROOT, 'bin', exeName);
  if (fs.existsSync(localBinCandidate)) {
    return localBinCandidate;
  }

  const repoBinCandidate = path.join(env.REPO_ROOT, 'bin', exeName);
  if (fs.existsSync(repoBinCandidate)) {
    return repoBinCandidate;
  }

  return binary;
}

/**
 * Safely spawns an external command with array arguments (never shell interpolation).
 */
export function runProcess(
  command: string,
  args: string[],
  options: SpawnOptions = {}
): Promise<SpawnResult> {
  const { cwd, timeoutMs = 30 * 60 * 1000, onStderrLine, onStdoutLine } = options;

  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env: { ...process.env, ...options.env },
      shell: false,
      windowsHide: true,
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            if (!settled) {
              settled = true;
              child.kill('SIGKILL');
              reject(
                new Error(
                  `Command "${command} ${args.join(' ')}" timed out after ${Math.round(
                    timeoutMs / 1000
                  )}s`
                )
              );
            }
          }, timeoutMs)
        : null;

    child.stdout?.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      stdout += text;
      if (onStdoutLine) {
        for (const line of text.split(/\r?\n/)) {
          if (line.trim()) onStdoutLine(line);
        }
      }
    });

    child.stderr?.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      stderr += text;
      if (onStderrLine) {
        for (const line of text.split(/\r?\n/)) {
          if (line.trim()) onStderrLine(line);
        }
      }
    });

    child.on('error', (err) => {
      if (timer) clearTimeout(timer);
      if (!settled) {
        settled = true;
        reject(err);
      }
    });

    child.on('close', (code) => {
      if (timer) clearTimeout(timer);
      if (settled) return;
      settled = true;
      const exitCode = code ?? 1;
      if (exitCode !== 0) {
        const tail = stderr.trim().slice(-1200) || stdout.trim().slice(-600);
        reject(
          new Error(`Command "${command}" exited with code ${exitCode}: ${tail || 'Unknown error'}`)
        );
      } else {
        resolve({ stdout, stderr, exitCode });
      }
    });
  });
}

/**
 * Checks whether a binary is available and executable.
 */
export async function checkBinaryAvailable(
  binary: 'ffmpeg' | 'ffprobe' | 'yt-dlp'
): Promise<boolean> {
  const cmd = resolveBinaryCommand(binary);
  const versionFlag = binary === 'yt-dlp' ? '--version' : '-version';
  try {
    await runProcess(cmd, [versionFlag], { timeoutMs: 8000 });
    return true;
  } catch {
    return false;
  }
}
