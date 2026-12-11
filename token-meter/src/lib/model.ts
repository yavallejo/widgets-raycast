/** Tipos y utilidades puras compartidas por el widget Token Meter. */

export type GaugeAction =
  | { kind: "open"; title: string; url: string }
  | { kind: "copy"; title: string; content: string };

export interface GaugeSpec {
  /** id estable y único en la tarjeta — nunca un índice */
  id: string;
  title: string;
  value: string;
  fraction?: number;
  /** "green" | "orange" | "red" — mapeado a Color.* en la capa UI */
  color?: "green" | "orange" | "red" | "blue";
  subtitle?: string;
  tooltip?: string;
  isStale?: boolean;
  actions?: GaugeAction[];
}

/** 12_400_000 → "12.4M" · 984_000 → "984K" · 420 → "420" */
export function formatTokens(n: number): string {
  const compact = (v: number, suffix: string) => {
    const s = v.toFixed(1);
    return `${s.endsWith(".0") ? s.slice(0, -2) : s}${suffix}`;
  };
  if (n >= 1_000_000) return compact(n / 1_000_000, "M");
  if (n >= 1_000) return compact(n / 1_000, "K");
  return String(n);
}

/** Severidad según % de ventana USADA (no restante). */
export function severityFor(utilPct: number): GaugeSpec["color"] {
  if (utilPct >= 90) return "red";
  if (utilPct >= 60) return "orange";
  return "green";
}

/** % restante, recortado a [0, 100] y sin decimales. */
export function pctLeft(utilPct: number): number {
  return Math.min(100, Math.max(0, Math.round(100 - utilPct)));
}

/** "2026-12-12T01:00:00Z" + tz → "1:00 a. m."-ish; null si no hay fecha. */
export function formatReset(iso: string | null | undefined, now: Date, timeZone?: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", timeZone }).format(date);
}

/** Expande un `~` inicial contra `home` (preferences no lo hacen). */
export function expandTilde(path: string, home: string): string {
  if (path === "~") return home;
  if (path.startsWith("~/")) return `${home.replace(/\/$/, "")}${path.slice(1)}`;
  return path;
}
