/**
 * Server-side access to Spyglass Lookout scan data.
 *
 * The loaded dataset is the public Bristol pedestrians sample, scanned by
 * the real `lookout scan --json` CLI (santleme/spyglass-lookout). Aggregates
 * and worst-case example issues live in src/data/bristol.json with their
 * provenance; nothing here invents numbers.
 */
import bristol from "@/data/bristol.json";

type IssueType = keyof typeof bristol.examples;

const TYPE_LABELS: Record<string, string> = {
  out_of_bounds_annotation: "Out-of-bounds boxes",
  tiny_annotation: "Too small to verify",
  empty_images: "Empty images",
};

const TYPE_MEANING: Record<string, string> = {
  out_of_bounds_annotation:
    "Boxes extend past the frame edge; trainers clip, drop or distort them inconsistently.",
  tiny_annotation:
    "Under the verifiable size; a measurement limit, not proof of error. Do not auto-drop.",
  empty_images:
    "Images with no annotations; keep as negatives or drop, but decide before training.",
};

export function scanSummary() {
  return {
    dataset: "Bristol pedestrians (public sample)",
    verdict: bristol.verdict,
    images: bristol.dataset.images,
    annotations: bristol.dataset.annotations,
    categories: bristol.dataset.categories,
    class_counts: bristol.dataset.class_counts,
    empty_images: bristol.dataset.empty_images,
    empty_ratio: bristol.empty_ratio,
    total_issues: bristol.summary.total_issues,
    by_severity: bristol.summary.by_severity,
    issue_groups: Object.entries(bristol.summary.by_type).map(([type, count]) => ({
      type,
      label: TYPE_LABELS[type] ?? type,
      count,
      severity: type === "empty_images" ? "medium" : "low",
      meaning: TYPE_MEANING[type] ?? "",
    })),
    max_overflow_px: bristol.max_overflow_px,
    coverage_notes: bristol.coverage.notes,
    provenance: bristol.provenance,
  };
}

export function issueExamples(type: string, limit = 3) {
  const examples = bristol.examples[type as IssueType];
  if (!examples) {
    return {
      error: `Unknown issue type "${type}". Available: ${Object.keys(bristol.examples).join(", ")}`,
    };
  }
  return {
    type,
    label: TYPE_LABELS[type] ?? type,
    total_of_type: bristol.summary.by_type[type as keyof typeof bristol.summary.by_type],
    worst_examples: examples.slice(0, Math.max(1, Math.min(limit, 5))),
  };
}

export function classBalance() {
  const total = bristol.dataset.annotations;
  return {
    total_annotations: total,
    classes: Object.entries(bristol.dataset.class_counts).map(([name, count]) => ({
      name,
      count,
      share: Math.round((count / total) * 1000) / 10,
    })),
    note: "Single-class dataset: balance is trivially 100% person. Imbalance checks matter on multi-class data.",
  };
}

export function repairPlan() {
  const byType = bristol.summary.by_type;
  return {
    dry_run: true,
    note: "Non-destructive plan from `lookout repair --dry-run` semantics: nothing is edited until a human applies it.",
    steps: [
      {
        action: "Clip out-of-bounds boxes to the frame",
        count: byType.out_of_bounds_annotation,
        detail:
          "Fix clipping in the exporter so downstream tools see identical geometry, then rescan. Max overflow is only 4.47 px, so clipping loses almost nothing.",
      },
      {
        action: "Decide the empty images",
        count: bristol.dataset.empty_images,
        detail:
          "213 of 900 images (23.7%) have no annotations. Keep as deliberate negatives or drop intro/outro frames paid as data.",
      },
      {
        action: "Review tiny annotations at native resolution",
        count: byType.tiny_annotation,
        detail:
          "Too small to verify is not proof of error. Check a sample zoomed in; exclude from evaluation if they stay unverifiable. Never auto-drop.",
      },
      {
        action: "Freeze a baseline and gate CI on new issues",
        count: bristol.summary.total_issues,
        detail:
          "`lookout scan --write-baseline baseline.json`, then `--baseline baseline.json --fail-on high` fails only on regressions.",
      },
    ],
  };
}

/**
 * Pick and run the lookout operation a question needs, server-side.
 * Used on model lanes that reject tool definitions (measured 2026-12-18:
 * the anonymous Pollinations lane returns 400 on any `tools` payload).
 * On OpenUI Gateway the model calls the same operations as tools itself.
 */
export function contextForQuestion(question: string) {
  const q = question.toLowerCase();
  if (/(repair|fix|plan|what.*first|improve)/.test(q)) {
    return { operation: "lookout_repair", data: repairPlan() };
  }
  if (/(class|balance|imbalance|distribution)/.test(q)) {
    return { operation: "lookout_classes", data: classBalance() };
  }
  if (/(empty|negative|no annotations)/.test(q)) {
    return {
      operation: "lookout_issues(empty_images) + lookout_scan",
      data: { scan: scanSummary(), issues: issueExamples("empty_images", 1) },
    };
  }
  if (/(tiny|small|too small|unverifiable)/.test(q)) {
    return {
      operation: "lookout_issues(tiny_annotation)",
      data: issueExamples("tiny_annotation", 3),
    };
  }
  if (/(out.of.bounds|border|edge|overflow|evidence|worst|inspect|example)/.test(q)) {
    return {
      operation: "lookout_issues(out_of_bounds_annotation)",
      data: issueExamples("out_of_bounds_annotation", 3),
    };
  }
  return { operation: "lookout_scan", data: scanSummary() };
}
