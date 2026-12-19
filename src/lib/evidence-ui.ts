/**
 * Pure helpers for the interactive evidence UI. No imports, so they can be
 * unit-tested with plain node type-stripping (scripts/test-evidence-ui.mjs).
 */

/** Map a human group label / card title back to the scan issue type. */
export function inferIssueType(text: string): string | null {
  const t = text.toLowerCase();
  if (/(out.of.bounds|past the|overflow|frame edge|border|clipped)/.test(t))
    return "out_of_bounds_annotation";
  if (/(tiny|too small|small to verify|unverifiable)/.test(t)) return "tiny_annotation";
  if (/(empty|no annotations|negative)/.test(t)) return "empty_images";
  if (/(leak|split)/.test(t)) return "split_leakage";
  if (/(duplicate|overlap)/.test(t)) return "duplicate_overlap";
  if (/(giant)/.test(t)) return "giant_annotation";
  if (/(imbalance|class balance)/.test(t)) return "class_imbalance";
  return null;
}

/** Pull "#3003" / "annotation 3003" out of a model-written evidence string. */
export function parseAnnotationId(text: string): number | null {
  const m = text.match(/(?:annotation|ann\.?|#)\s*#?(\d{1,7})\b/i);
  return m ? Number(m[1]) : null;
}

export interface BoxGeometry {
  /** Visible (frame-clipped) box, as % of frame width/height. */
  left: number;
  top: number;
  width: number;
  height: number;
  /** True when part of the box falls outside the frame. */
  clipped: boolean;
  /** Center of the full box as % — zoom transform-origin. */
  originX: number;
  originY: number;
}

export function boxGeometry(
  bbox: [number, number, number, number],
  frame: [number, number],
): BoxGeometry {
  const [x, y, w, h] = bbox;
  const [fw, fh] = frame;
  const cx = Math.max(0, x);
  const cy = Math.max(0, y);
  const cw = Math.max(0, Math.min(x + w, fw) - cx);
  const ch = Math.max(0, Math.min(y + h, fh) - cy);
  return {
    left: (cx / fw) * 100,
    top: (cy / fh) * 100,
    width: (cw / fw) * 100,
    height: (ch / fh) * 100,
    clipped: cx !== x || cy !== y || cw !== w || ch !== h,
    originX: Math.min(100, Math.max(0, ((x + w / 2) / fw) * 100)),
    originY: Math.min(100, Math.max(0, ((y + h / 2) / fh) * 100)),
  };
}

export type Decision = "accepted" | "ignored" | "flagged";

/** Count decisions by kind for the on-screen summary. */
export function decisionSummary(decisions: Record<string, Decision>) {
  const counts = { accepted: 0, ignored: 0, flagged: 0, total: 0 };
  for (const d of Object.values(decisions)) {
    counts[d] += 1;
    counts.total += 1;
  }
  return counts;
}
