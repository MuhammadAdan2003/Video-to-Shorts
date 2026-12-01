import path from 'node:path';

/**
 * Converts an arbitrary string into a clean filesystem-safe slug.
 */
export function slugify(input: string, maxLength = 48): string {
  const cleaned = input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');

  const truncated = cleaned.slice(0, maxLength).replace(/-+$/g, '');
  return truncated || 'untitled';
}

/**
 * Formats an integer rank into a 2-digit prefix (e.g., 1 -> "01").
 */
export function formatRankPrefix(rank: number): string {
  return String(Math.max(1, rank)).padStart(2, '0');
}

/**
 * Escapes an absolute filesystem path for safe injection into FFmpeg's `ass='...'` filter
 * across Windows, macOS, and Linux.
 *
 * On Windows, backslashes `\` break libavfilter parsing and drive colons `C:` are parsed
 * as filter option delimiters unless converted to `C\:/path/to/file.ass`.
 */
export function escapeFfmpegFilterPath(filePath: string): string {
  const resolved = path.resolve(filePath);
  return resolved
    .replace(/\\/g, '/')
    .replace(/:/g, '\\:')
    .replace(/'/g, "'\\\\\\''")
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]');
}

/**
 * Guards against path traversal by verifying that `targetPath` resolves inside `allowedBaseDir`.
 * Returns the resolved target path or throws an Error if outside the base directory.
 */
export function assertPathInsideBase(targetPath: string, allowedBaseDir: string): string {
  const resolvedBase = path.resolve(allowedBaseDir);
  const resolvedTarget = path.resolve(targetPath);

  const normalizedBase =
    process.platform === 'win32' ? resolvedBase.toLowerCase() : resolvedBase;
  const normalizedTarget =
    process.platform === 'win32' ? resolvedTarget.toLowerCase() : resolvedTarget;

  if (
    normalizedTarget !== normalizedBase &&
    !normalizedTarget.startsWith(normalizedBase + path.sep)
  ) {
    throw new Error('Access denied: target path is outside the allowed export directory.');
  }

  return resolvedTarget;
}

/**
 * Converts a path relative to a base directory into a forward-slash URL segment.
 */
export function toPosixRelativePath(fromBaseDir: string, fullOrRelativePath: string): string {
  const absBase = path.resolve(fromBaseDir);
  const absTarget = path.isAbsolute(fullOrRelativePath)
    ? path.resolve(fullOrRelativePath)
    : path.resolve(absBase, fullOrRelativePath);

  const rel = path.relative(absBase, absTarget);
  return rel.split(path.sep).join('/');
}
