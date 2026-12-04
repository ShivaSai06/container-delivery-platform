export const NA = "Not available";

export function short(sha: string | null | undefined, length = 7): string {
  return sha && /^[0-9a-f]{7,}$/.test(sha) ? sha.slice(0, length) : "unknown";
}

export function shortDigest(digest: string | null | undefined): string {
  return digest && digest.startsWith("sha256:") ? `sha256:${digest.slice(7, 19)}…` : NA;
}

export function mib(bytes: number | null | undefined): string {
  return bytes == null ? NA : `${(bytes / 1048576).toFixed(1)} MiB`;
}

export function percent(part: number | null | undefined, whole: number | null | undefined): string {
  if (part == null || whole == null || whole <= 0) return NA;
  return `${((part / whole) * 100).toFixed(1)}%`;
}

export function duration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const days = Math.floor(s / 86400);
  const hours = Math.floor((s % 86400) / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${s % 60}s`;
  return `${s}s`;
}

export function ago(iso: string | null | undefined, now: Date): string {
  if (!iso) return NA;
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return NA;
  return `${duration((now.getTime() - then) / 1000)} ago`;
}

export function utc(date: Date): string {
  return `${date.toISOString().slice(11, 19)} UTC`;
}
