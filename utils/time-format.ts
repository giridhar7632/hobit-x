/** Elapsed time label for an active timer: "45s", "12 min", "12m 30s". */
export function formatActiveTime(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (s === 0) return `${m} min`;
  return `${m}m ${s}s`;
}
