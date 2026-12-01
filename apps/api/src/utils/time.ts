/**
 * Formats seconds into Advanced SubStation Alpha (ASS) timestamp format: `H:MM:SS.cc`
 * where `cc` is centiseconds (00..99).
 */
export function formatAssTime(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const totalCentiseconds = Math.round(clamped * 100);

  const cs = totalCentiseconds % 100;
  const totalSeconds = Math.floor(totalCentiseconds / 100);
  const s = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const m = totalMinutes % 60;
  const h = Math.floor(totalMinutes / 60);

  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  const cc = String(cs).padStart(2, '0');

  return `${h}:${mm}:${ss}.${cc}`;
}

/**
 * Formats seconds into `MM:SS` (or `HH:MM:SS` if >= 1 hour).
 */
export function formatTimestampMmSs(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const s = clamped % 60;
  const totalMinutes = Math.floor(clamped / 60);
  const m = totalMinutes % 60;
  const h = Math.floor(totalMinutes / 60);

  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');

  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

/**
 * Formats a date as `YYYY-MM-DD`.
 */
export function formatDateYyyyMmDd(date: Date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}
