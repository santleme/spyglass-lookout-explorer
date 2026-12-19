import { isDemoReadonly } from "@/lib/env";
import { scanFromReport } from "@/lib/lookout";
import { SESSION_COOKIE, sessionIdFromCookieHeader, setSessionScan } from "@/lib/session";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

export const runtime = "nodejs";

const execFileAsync = promisify(execFile);
const MAX_BYTES = 25 * 1024 * 1024;

/**
 * Upload a COCO annotations JSON and scan it with the real Lookout CLI
 * (`lookout scan --json`). Install it with:
 *   pip install git+https://github.com/santleme/spyglass-lookout
 * Override the binary with LOOKOUT_BIN.
 */
export async function POST(req: Request) {
  if (isDemoReadonly()) {
    return Response.json(
      {
        error: {
          message:
            "This is a public read-only demo over the Bristol sample, so uploads are disabled. Run the repo locally to audit your own COCO dataset.",
        },
      },
      { status: 403 },
    );
  }
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: { message: "Send a COCO annotations .json file." } }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return Response.json({ error: { message: "File over 25 MB." } }, { status: 413 });
  }

  const text = await file.text();
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    if (!Array.isArray(parsed.images) || !Array.isArray(parsed.annotations)) {
      throw new Error("not COCO");
    }
  } catch {
    return Response.json(
      { error: { message: "That is not a COCO annotations JSON (needs images[] and annotations[])." } },
      { status: 400 },
    );
  }

  const dir = await mkdtemp(join(tmpdir(), "lookout-upload-"));
  try {
    await writeFile(join(dir, "annotations.json"), text);
    const bin = process.env.LOOKOUT_BIN || "lookout";
    let stdout: string;
    try {
      ({ stdout } = await execFileAsync(bin, ["scan", dir, "--json"], {
        timeout: 60_000,
        maxBuffer: 32 * 1024 * 1024,
      }));
    } catch (error) {
      // Exit 1 means issues at/above the fail threshold; the JSON report is
      // still on stdout and is the result we want.
      const e = error as { stdout?: string; code?: string };
      if (e.stdout && e.stdout.trim().startsWith("{")) {
        stdout = e.stdout;
      } else if (e.code === "ENOENT") {
        return Response.json(
          {
            error: {
              message:
                "Lookout CLI not found on the server. Install: pip install git+https://github.com/santleme/spyglass-lookout (or set LOOKOUT_BIN).",
            },
          },
          { status: 503 },
        );
      } else {
        throw error;
      }
    }

    const report = JSON.parse(stdout) as Record<string, unknown>;
    const name = file.name.replace(/\.json$/i, "") || "Uploaded dataset";
    const scan = scanFromReport(name, report);

    const existing = sessionIdFromCookieHeader(req.headers.get("cookie"));
    const sessionId = existing || crypto.randomUUID();
    setSessionScan(sessionId, scan);

    return Response.json(
      {
        dataset: scan.name,
        verdict: scan.verdict,
        images: scan.dataset.images,
        annotations: scan.dataset.annotations,
        total_issues: scan.summary.total_issues,
        by_severity: scan.summary.by_severity,
      },
      {
        headers: {
          "Set-Cookie": `${SESSION_COOKIE}=${sessionId}; Path=/; HttpOnly; SameSite=Lax`,
        },
      },
    );
  } catch (error) {
    return Response.json(
      { error: { message: `Scan failed: ${error instanceof Error ? error.message : String(error)}` } },
      { status: 500 },
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
