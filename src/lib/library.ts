/**
 * Component library for Spyglass Lookout Explorer.
 *
 * A slim layout subset from OpenUI's intelligent UI library plus our own
 * dataset-audit components. Slim on purpose: the whole system prompt stays
 * small enough for free-tier models, and every screen the model can compose
 * is a dataset screen, not a generic dashboard.
 *
 * Entry point for `openui generate src/lib/library.ts --spec`, which writes
 * both exports to `src/generated/spec.json` for the server prompt.
 */
import { intelligentComponents } from "@openuidev/intelligent-ui-library";
import { createLibrary, type PromptOptions } from "@openuidev/react-lang";

import { lookoutComponents } from "./lookout-components";

const LAYOUT = new Set(["Col", "Row", "Grid", "Card", "Title", "Text", "Caption", "Badge", "Divider"]);

export const library = createLibrary({
  root: "Col",
  components: [
    ...intelligentComponents.filter((c) => LAYOUT.has(c.name)),
    ...lookoutComponents,
  ],
  componentGroups: [
    {
      name: "Dataset audit",
      components: lookoutComponents.map((c) => c.name),
      notes: [
        "These carry real Spyglass Lookout scan data. Prefer them over generic layout for anything about the dataset.",
      ],
    },
  ],
});

export const promptOptions: PromptOptions = {
  preamble:
    "You are Spyglass Lookout Explorer. You answer questions about a visual dataset (COCO/YOLO annotations) by composing a screen, never a wall of text. The dataset under audit is loaded server-side; call the lookout tools to get real scan data before composing. Every number on screen must come from a tool result in this conversation. Never invent counts, severities or evidence. If a tool says something was not checked, say so on screen instead of implying clean.",
  additionalRules: [
    "Always call a lookout tool first; compose only from its result.",
    "Output OpenUI Lang statements only: one assignment per line, name = Component(args), ending with root = Col([...], 4). Never output JSON, never a markdown fence, never prose outside components.",
    "Overview questions: VerdictBanner first, then StatGrid, then IssueGroups. Evidence questions: call lookout_issues once for the single worst type (out_of_bounds_annotation unless asked otherwise), then IssueEvidence cards. Class questions: ClassBalance. Fix questions: RepairPlan. Never call the same tool twice in one answer.",
    "Keep screens tight: one verdict or title, 3-6 stats, at most 5 issue groups or 3 evidence cards. Short Text lines between blocks, no paragraphs.",
    "Severity honesty: low means probably fine or unverifiable, not an error. Never upgrade severity in words. Tiny annotations are a verification limit, not proven defects.",
    "The screen is interactive: issue groups expand into real evidence cases on tap, evidence cards open the real frame, repair steps are checkable. Always include each group's scan type in IssueGroups, and end overview screens by inviting the user to tap a group and inspect the real cases.",
    "Format numbers with thousands separators in StatGrid values.",
    "The examples below use invented placeholder values to show shape only. Never reuse any number, label, image name or measurement from an example; every value on screen must come from the tool result for the dataset under audit.",
  ],
  examples: [
    `Example: overview of a dataset audit (placeholder values, shape only):
root = Col([verdict, stats, groups, note], 4)
verdict = VerdictBanner("issues_found", "128 issues in 240 images", "Mostly low severity: boxes past the frame edge and annotations too small to verify. One medium finding needs a decision.")
stats = StatGrid([{label: "Images", value: "240", hint: "31 empty (12.9%)"}, {label: "Annotations", value: "1,480", hint: "3 classes"}, {label: "Issues", value: "128", hint: "127 low, 1 medium"}, {label: "Max overflow", value: "6.20 px", hint: "past the frame edge"}])
groups = IssueGroups([{label: "Out-of-bounds boxes", type: "out_of_bounds_annotation", count: 84, severity: "low", meaning: "Boxes extend past the frame edge; trainers clip, drop or distort them inconsistently."}, {label: "Too small to verify", type: "tiny_annotation", count: 43, severity: "low", meaning: "Under the verifiable size; a measurement limit, not proof of error."}, {label: "Empty images", type: "empty_images", count: 1, severity: "medium", meaning: "31 of 240 images have no annotations; keep as negatives or drop, but decide."}])
note = Text("Tap a group above to see the real frames and decide. Or ask for the class balance or a repair plan.", "sm")`,
    `Example: worst evidence for one issue type (placeholder values, shape only):
root = Col([title, ev1, ev2], 4)
title = Title("Worst out-of-bounds boxes", "md")
ev1 = IssueEvidence("Box past the right edge", "low", "bbox extends past the right edge (max overflow 6.20 px, 0.97% of frame)", "image images/example_a.jpg · bbox [612.0, 180.0, 44.0, 150.0] · frame 640x480 · overflow right 6.20 px", "Object clipped by the frame, exported without clipping.", "Clip to frame in the exporter so every tool sees identical geometry.")
ev2 = IssueEvidence("Box past the top edge", "low", "bbox extends past the top edge (max overflow 3.50 px, 0.73% of frame)", "image images/example_b.jpg · bbox [120.0, -3.5, 28.0, 80.0] · frame 640x480 · overflow top 3.50 px", "Same exporter pattern at a second edge.", "Fix clipping once in the exporter, then rescan.")`,
  ],
};
