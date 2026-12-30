import type { StepDto } from "./types";

export interface SavedConnection {
  id: string;
  name: string;
  pg_url: string;
  is_external: boolean;
}

export const SAVED_CONNS_KEY = "sql-devtools-connections";
export const TIMELINE_PAGE_SIZE = 25;
export const TABLE_PAGE_SIZE = 50;

export function redactUrlDisplay(url: string): string {
  return url.replace(/(postgres(?:ql)?:\/\/[^:/@]+):([^@]+)@/i, "$1:****@");
}

export function loadSavedConnections(): SavedConnection[] {
  try {
    const raw = localStorage.getItem(SAVED_CONNS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (c): c is SavedConnection =>
          Boolean(
            c && typeof c.pg_url === "string" && typeof c.name === "string"
          )
      );
    }
  } catch {
    // ignore corrupted storage
  }
  return [];
}

export function saveSavedConnections(conns: SavedConnection[]): void {
  try {
    localStorage.setItem(SAVED_CONNS_KEY, JSON.stringify(conns));
  } catch {
    // ignore quota errors
  }
}

export function defaultConnName(url: string, isExternal: boolean): string {
  try {
    const u = new URL(url);
    const hostPort = u.port ? `${u.hostname}:${u.port}` : u.hostname;
    const db = u.pathname.replace(/^\//, "");
    if (!isExternal && u.port === "5433") return "Local Playground (:5433)";
    return db ? `${hostPort}/${db}` : hostPort;
  } catch {
    return url.slice(0, 32);
  }
}

export function formatStepTime(ts: string): string {
  if (!ts) return "";
  const m = ts.match(/\b(\d{2}:\d{2}:\d{2})/);
  return m ? m[1] : ts.slice(0, 19);
}

export function parseJsonObj(
  raw: string | null
): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

export function formatVal(v: unknown): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "string") return JSON.stringify(v);
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

export function isStepMark(step: StepDto): boolean {
  if (typeof step.is_mark === "boolean") return step.is_mark;
  return step.mark.length > 0 && !step.mark.startsWith("at:");
}

export function summarizeStepCounts(step: StepDto) {
  let added = 0;
  let removed = 0;
  let changed = 0;
  let ddl = 0;
  for (const tc of step.table_changes) {
    added += tc.added;
    removed += tc.removed;
    changed += tc.changed;
    if (tc.structure.trim().length > 0 || tc.kind !== "table") {
      ddl += 1;
    }
  }
  return { added, removed, changed, ddl };
}
