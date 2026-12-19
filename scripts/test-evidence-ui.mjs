// Unit checks for the interactive evidence helpers.
// Run: node --experimental-strip-types scripts/test-evidence-ui.mjs
import assert from "node:assert";
import {
  boxGeometry,
  decisionSummary,
  inferIssueType,
  parseAnnotationId,
} from "../src/lib/evidence-ui.ts";

assert.equal(inferIssueType("Out-of-bounds boxes"), "out_of_bounds_annotation");
assert.equal(inferIssueType("Box past the right edge"), "out_of_bounds_annotation");
assert.equal(inferIssueType("Too small to verify"), "tiny_annotation");
assert.equal(inferIssueType("Empty images"), "empty_images");
assert.equal(inferIssueType("Class balance"), "class_imbalance");
assert.equal(inferIssueType("Something else"), null);

assert.equal(parseAnnotationId("annotation #3003 in images/000340.jpg"), 3003);
assert.equal(parseAnnotationId("bbox [817.1, 274.5]"), null);

// Worst Bristol case: box past the right edge of an 854x480 frame.
const g = boxGeometry([817.1, 274.53, 41.37, 204.16], [854, 480]);
assert.equal(g.clipped, true);
assert.ok(Math.abs(g.left - (817.1 / 854) * 100) < 1e-9);
assert.ok(Math.abs(g.left + g.width - 100) < 1e-9, "visible box ends at frame edge");

// Top-edge case.
const t = boxGeometry([160.96, -4.1, 30.18, 89.7], [854, 480]);
assert.equal(t.clipped, true);
assert.equal(t.top, 0);

// Fully inside: not clipped.
const inside = boxGeometry([100, 100, 50, 80], [854, 480]);
assert.equal(inside.clipped, false);

const s = decisionSummary({ a: "accepted", b: "accepted", c: "flagged", d: "ignored" });
assert.deepEqual(s, { accepted: 2, ignored: 1, flagged: 1, total: 4 });

console.log("evidence-ui helpers: all checks passed");
