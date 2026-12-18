import { bristolScan, type ScanData } from "@/lib/lookout";

/**
 * In-memory per-session dataset store. Default is the Bristol sample;
 * an upload replaces it for that browser session only. Nothing persists
 * to disk beyond the scan itself.
 */
const globalStore = globalThis as typeof globalThis & {
  __lookoutSessions?: Map<string, ScanData>;
};
const sessions = (globalStore.__lookoutSessions ??= new Map<string, ScanData>());

export const SESSION_COOKIE = "lookout_session";

export function scanForSession(sessionId: string | undefined): ScanData {
  return (sessionId && sessions.get(sessionId)) || bristolScan;
}

export function setSessionScan(sessionId: string, scan: ScanData) {
  sessions.set(sessionId, scan);
}

export function sessionIdFromCookieHeader(cookie: string | null): string | undefined {
  if (!cookie) return undefined;
  for (const part of cookie.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === SESSION_COOKIE) return rest.join("=");
  }
  return undefined;
}
