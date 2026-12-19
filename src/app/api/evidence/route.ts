import { evidenceCases } from "@/lib/lookout";
import { scanForSession, sessionIdFromCookieHeader } from "@/lib/session";

export const runtime = "nodejs";

/**
 * Worst cases of one issue type for the interactive screen.
 * Clicking an issue group or evidence card fetches this instead of calling
 * the model again: instant, deterministic, straight from the scan data.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const type = url.searchParams.get("type") ?? "";
  const scan = scanForSession(sessionIdFromCookieHeader(req.headers.get("cookie")));
  const cases = evidenceCases(scan, type, 5);
  return Response.json(
    { dataset: scan.name, type, total: scan.summary.by_type[type] ?? 0, cases },
    { headers: { "Cache-Control": "no-store" } },
  );
}
