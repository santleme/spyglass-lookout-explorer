import {
  classBalance,
  issueExamples,
  repairPlan,
  scanSummary,
  type ScanData,
} from "@/lib/lookout";
import { tool } from "ai";
import { z } from "zod";

/**
 * The model's tools are Spyglass Lookout operations over the loaded dataset.
 * Descriptions stay short: tool definitions count against free-tier prompt
 * limits.
 */
export function makeTools(scan: ScanData) {
  return {
  lookout_scan: tool({
    description:
      "Scan summary of the loaded dataset: verdict, images, annotations, issue counts by type and severity, coverage notes.",
    inputSchema: z.object({}),
    execute: async () => scanSummary(scan),
  }),
  lookout_issues: tool({
    description:
      "Worst example issues of one type with evidence, hypothesis and next step (lookout inspect).",
    inputSchema: z.object({
      type: z
        .enum(["out_of_bounds_annotation", "tiny_annotation", "empty_images"])
        .describe("Issue type to inspect."),
      limit: z.number().int().min(1).max(5).optional().describe("Examples to return, default 3."),
    }),
    execute: async ({ type, limit }) => issueExamples(scan, type, limit ?? 3),
  }),
  lookout_classes: tool({
    description: "Annotation count and share per class.",
    inputSchema: z.object({}),
    execute: async () => classBalance(scan),
  }),
  lookout_repair: tool({
    description: "Non-destructive repair plan (dry-run) for the loaded dataset.",
    inputSchema: z.object({}),
    execute: async () => repairPlan(scan),
  }),
  } as const;
}
