/**
 * Server-side access to Spyglass Lookout scan data.
 *
 * Default dataset: the public Bristol pedestrians sample, scanned by the
 * real `lookout scan --json` CLI (santleme/spyglass-lookout). Aggregates and
 * worst-case example issues live in src/data/bristol.json with provenance.
 * Uploaded COCO files are scanned by the same CLI (see /api/upload) and
 * normalized into the same shape. Nothing here invents numbers.
 */
import bristol from "@/data/bristol.json";

export interface Issue {
  id: string;
  type: string;
  severity: string;
  message: string;
  evidence: Record<string, unknown>;
  hypothesis: string;
  next_step: string;
}

export interface ScanData {
  name: string;
  verdict: string;
  dataset: {
    images: number;
    annotations: number;
    categories: string[];
    class_counts: Record<string, number>;
    empty_images: number;
  };
  summary: {
    total_issues: number;
    by_severity: Record<string, number>;
    by_type: Record<string, number>;
  };
  coverageNotes: string[];
  examples: Record<string, Issue[]>;
  maxOverflowPx?: number;
  provenance?: unknown;
}

export const bristolScan: ScanData = {
  name: "Bristol pedestrians (public sample)",
  verdict: bristol.verdict,
  dataset: bristol.dataset,
  summary: bristol.summary,
  coverageNotes: bristol.coverage.notes,
  examples: bristol.examples as Record<string, Issue[]>,
  maxOverflowPx: bristol.max_overflow_px,
  provenance: bristol.provenance,
};

/** Normalize a raw `lookout scan --json` report into ScanData. */
export function scanFromReport(name: string, report: Record<string, unknown>): ScanData {
  const dataset = report.dataset as ScanData["dataset"];
  const summary = report.summary as ScanData["summary"];
  const coverage = (report.coverage ?? {}) as { notes?: string[] };
  const issues = (report.issues ?? []) as Issue[];
  const examples: Record<string, Issue[]> = {};
  const sevRank: Record<string, number> = { high: 0, medium: 1, low: 2, info: 3 };
  for (const issue of [...issues].sort(
    (a, b) => (sevRank[a.severity] ?? 9) - (sevRank[b.severity] ?? 9),
  )) {
    const bucket = (examples[issue.type] ??= []);
    if (bucket.length < 5) bucket.push(issue);
  }
  return {
    name,
    verdict: String(report.verdict ?? "not_validated"),
    dataset,
    summary,
    coverageNotes: coverage.notes ?? [],
    examples,
    provenance: { tool: report.tool, scan_version: report.version },
  };
}

const TYPE_LABELS: Record<string, string> = {
  out_of_bounds_annotation: "Out-of-bounds boxes",
  tiny_annotation: "Too small to verify",
  empty_images: "Empty images",
  giant_annotation: "Giant annotations",
  duplicate_overlap: "Duplicate overlaps",
  nested_annotation: "Nested annotations",
  singleton_class: "Singleton classes",
  temporal_coverage: "Temporal coverage",
  split_leakage: "Split leakage",
  class_imbalance: "Class imbalance",
};

const TYPE_MEANING: Record<string, string> = {
  out_of_bounds_annotation:
    "Boxes extend past the frame edge; trainers clip, drop or distort them inconsistently.",
  tiny_annotation:
    "Under the verifiable size; a measurement limit, not proof of error. Do not auto-drop.",
  empty_images:
    "Images with no annotations; keep as negatives or drop, but decide before training.",
  split_leakage:
    "Near-identical images across train/val/test inflate validation; the split is lying.",
  class_imbalance: "One class dominates; the model learns the majority and ignores the rest.",
};

function groupSeverity(scan: ScanData, type: string): string {
  const ex = scan.examples[type]?.[0];
  return ex?.severity ?? "low";
}

export function scanSummary(scan: ScanData = bristolScan) {
  return {
    dataset: scan.name,
    verdict: scan.verdict,
    images: scan.dataset.images,
    annotations: scan.dataset.annotations,
    categories: scan.dataset.categories,
    class_counts: scan.dataset.class_counts,
    empty_images: scan.dataset.empty_images,
    empty_ratio:
      scan.dataset.images > 0
        ? Math.round((scan.dataset.empty_images / scan.dataset.images) * 10000) / 10000
        : 0,
    total_issues: scan.summary.total_issues,
    by_severity: scan.summary.by_severity,
    issue_groups: Object.entries(scan.summary.by_type)
      .sort((a, b) => b[1] - a[1])
      .map(([type, count]) => ({
        type,
        label: TYPE_LABELS[type] ?? type.replaceAll("_", " "),
        count,
        severity: groupSeverity(scan, type),
        meaning: TYPE_MEANING[type] ?? "",
      })),
    ...(scan.maxOverflowPx ? { max_overflow_px: scan.maxOverflowPx } : {}),
    coverage_notes: scan.coverageNotes,
    provenance: scan.provenance,
  };
}

export function issueExamples(scan: ScanData, type: string, limit = 3) {
  const examples = scan.examples[type];
  if (!examples) {
    return {
      error: `No "${type}" issues in this dataset. Present types: ${Object.keys(scan.examples).join(", ") || "none"}`,
    };
  }
  return {
    type,
    label: TYPE_LABELS[type] ?? type.replaceAll("_", " "),
    total_of_type: scan.summary.by_type[type],
    worst_examples: examples.slice(0, Math.max(1, Math.min(limit, 5))),
  };
}

/**
 * Real Bristol frames so a judge can see the actual image behind a flagged
 * box, served from the public dataset (PascalAkdov/bristol-pedestrians on
 * Hugging Face). Source: "Walking in BRISTOL" by POPtravel, CC BY 3.0, via
 * Wikimedia Commons (480p derivative). Only these frames are referenced;
 * uploaded datasets have no images here and the UI says so.
 */
const BRISTOL_FRAME_BASE =
  "https://huggingface.co/datasets/PascalAkdov/bristol-pedestrians/resolve/main/coco/images";
export const BRISTOL_FRAMES = new Set([
  "000000.jpg",
  "000021.jpg",
  "000065.jpg",
  "000067.jpg",
  "000259.jpg",
  "000340.jpg",
  "000740.jpg",
]);

export interface EvidenceCase {
  id: string;
  type: string;
  severity: string;
  message: string;
  hypothesis: string;
  nextStep: string;
  annotationId: number | null;
  imageName: string | null;
  imageUrl: string | null;
  bbox: [number, number, number, number] | null;
  frame: [number, number] | null;
  detail: string;
  fix: string;
}

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function fixProposal(type: string, ev: Record<string, unknown>): string {
  const bbox = Array.isArray(ev.bbox) ? (ev.bbox as number[]) : null;
  const size = Array.isArray(ev.image_size) ? (ev.image_size as number[]) : null;
  if (type === "out_of_bounds_annotation" && bbox && size) {
    const [x, y, w, h] = bbox;
    const cx = Math.max(0, x);
    const cy = Math.max(0, y);
    const cw = Math.min(x + w, size[0]) - cx;
    const ch = Math.min(y + h, size[1]) - cy;
    return `Clip the box to the frame in the exporter: [${cx.toFixed(1)}, ${cy.toFixed(1)}, ${cw.toFixed(1)}, ${ch.toFixed(1)}] instead of [${bbox.map((n) => n.toFixed(1)).join(", ")}], then rescan so every tool sees identical geometry.`;
  }
  if (type === "tiny_annotation") {
    return "Zoom to native resolution and verify a person is really there. If it stays unverifiable, exclude it from evaluation; never auto-drop it from training without that check.";
  }
  if (type === "empty_images") {
    return "Decide per frame: keep as deliberate negatives (they teach 'no person here') or drop intro/outro frames paid as data. Record the decision before training.";
  }
  return "Apply the next step, then rescan and confirm the issue count drops without new regressions.";
}

/** Worst cases of one issue type, shaped for the interactive evidence UI. */
export function evidenceCases(scan: ScanData, type: string, limit = 5): EvidenceCase[] {
  const examples = scan.examples[type] ?? [];
  const isBristol = scan === bristolScan;
  return examples.slice(0, Math.max(1, Math.min(limit, 5))).map((issue) => {
    const ev = issue.evidence ?? {};
    const imageRaw = typeof ev.image === "string" ? ev.image : null;
    const sample = Array.isArray(ev.sample) ? (ev.sample as string[]) : null;
    const imageName = (imageRaw ?? sample?.[0] ?? null)?.split("/").pop() ?? null;
    const bbox =
      Array.isArray(ev.bbox) && ev.bbox.length === 4
        ? (ev.bbox as [number, number, number, number])
        : null;
    const frame =
      Array.isArray(ev.image_size) && ev.image_size.length === 2
        ? (ev.image_size as [number, number])
        : null;
    const overflow = ev.overflow_px as Record<string, number> | undefined;
    const detailParts: string[] = [];
    if (imageName) detailParts.push(imageName);
    if (bbox) detailParts.push(`bbox [${bbox.map((n) => n.toFixed(1)).join(", ")}]`);
    if (frame) detailParts.push(`frame ${frame[0]}x${frame[1]}`);
    if (overflow)
      detailParts.push(
        Object.entries(overflow)
          .map(([side, px]) => `overflow ${side} ${px.toFixed(2)} px`)
          .join(" · "),
      );
    if (num(ev.width_px) && num(ev.height_px))
      detailParts.push(`size ${num(ev.width_px)!.toFixed(1)}x${num(ev.height_px)!.toFixed(1)} px`);
    if (num(ev.count)) detailParts.push(`${num(ev.count)} images, ${((num(ev.ratio) ?? 0) * 100).toFixed(1)}% of the dataset`);
    return {
      id: issue.id,
      type: issue.type,
      severity: issue.severity,
      message: issue.message,
      hypothesis: issue.hypothesis,
      nextStep: issue.next_step,
      annotationId: num(ev.annotation_id),
      imageName,
      imageUrl:
        isBristol && imageName && BRISTOL_FRAMES.has(imageName)
          ? `${BRISTOL_FRAME_BASE}/${imageName}`
          : null,
      bbox,
      frame,
      detail: detailParts.join(" · "),
      fix: fixProposal(issue.type, ev),
    };
  });
}

export function classBalance(scan: ScanData = bristolScan) {
  const total = scan.dataset.annotations;
  return {
    total_annotations: total,
    classes: Object.entries(scan.dataset.class_counts)
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({
        name,
        count,
        share: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
      })),
  };
}

export function repairPlan(scan: ScanData = bristolScan) {
  const byType = scan.summary.by_type;
  const steps: { action: string; count: number; detail: string }[] = [];
  if (byType.out_of_bounds_annotation) {
    steps.push({
      action: "Clip out-of-bounds boxes to the frame",
      count: byType.out_of_bounds_annotation,
      detail:
        "Fix clipping in the exporter so downstream tools see identical geometry, then rescan.",
    });
  }
  if (scan.dataset.empty_images) {
    steps.push({
      action: "Decide the empty images",
      count: scan.dataset.empty_images,
      detail:
        "Keep as deliberate negatives or drop frames paid as data. Decide before training, not after.",
    });
  }
  if (byType.tiny_annotation) {
    steps.push({
      action: "Review tiny annotations at native resolution",
      count: byType.tiny_annotation,
      detail:
        "Too small to verify is not proof of error. Check a sample zoomed in; exclude from evaluation if they stay unverifiable. Never auto-drop.",
    });
  }
  if (byType.split_leakage) {
    steps.push({
      action: "Re-split without leakage",
      count: byType.split_leakage,
      detail: "Group near-duplicate frames into one split so validation stops lying.",
    });
  }
  steps.push({
    action: "Freeze a baseline and gate CI on new issues",
    count: scan.summary.total_issues,
    detail:
      "`lookout scan --write-baseline baseline.json`, then `--baseline baseline.json --fail-on high` fails only on regressions.",
  });
  return {
    dry_run: true,
    note: "Non-destructive plan from `lookout repair --dry-run` semantics: nothing is edited until a human applies it.",
    steps,
  };
}

/**
 * Pick and run the lookout operation a question needs, server-side.
 * Used on model lanes that reject tool definitions (measured 2026-12-18:
 * the anonymous Pollinations lane returns 400 on any `tools` payload).
 * On OpenUI Gateway the model calls the same operations as tools itself.
 */
export function contextForQuestion(scan: ScanData, question: string) {
  const q = question.toLowerCase();
  if (/(repair|fix|plan|what.*first|improve)/.test(q)) {
    return { operation: "lookout_repair", data: repairPlan(scan) };
  }
  if (/(class|balance|imbalance|distribution)/.test(q)) {
    return { operation: "lookout_classes", data: classBalance(scan) };
  }
  if (/(empty|negative|no annotations)/.test(q)) {
    return {
      operation: "lookout_issues(empty_images) + lookout_scan",
      data: { scan: scanSummary(scan), issues: issueExamples(scan, "empty_images", 1) },
    };
  }
  if (/(tiny|small|too small|unverifiable)/.test(q)) {
    return {
      operation: "lookout_issues(tiny_annotation)",
      data: issueExamples(scan, "tiny_annotation", 3),
    };
  }
  if (/(leak|split|train.*val|duplicate)/.test(q)) {
    const type = scan.examples.split_leakage ? "split_leakage" : "duplicate_overlap";
    return { operation: `lookout_issues(${type})`, data: issueExamples(scan, type, 3) };
  }
  if (/(out.of.bounds|border|edge|overflow|evidence|worst|inspect|example)/.test(q)) {
    return {
      operation: "lookout_issues(out_of_bounds_annotation)",
      data: issueExamples(scan, "out_of_bounds_annotation", 3),
    };
  }
  return { operation: "lookout_scan", data: scanSummary(scan) };
}
