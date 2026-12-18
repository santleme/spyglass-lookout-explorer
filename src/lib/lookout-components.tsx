"use client";

/**
 * Domain components the model composes into dataset-audit screens.
 * These are the new OpenUI layer built for Burn The Chat; the data behind
 * them comes from Spyglass Lookout scans (see src/lib/lookout.ts).
 */
import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod";

const card: React.CSSProperties = {
  border: "1px solid rgba(128,128,128,0.35)",
  borderRadius: 14,
  padding: "14px 16px",
  background: "rgba(128,128,128,0.07)",
};
const label: React.CSSProperties = {
  fontSize: 11,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  opacity: 0.65,
  fontWeight: 600,
};
const sevColor: Record<string, string> = {
  high: "#e5484d",
  medium: "#f76b15",
  low: "#e5c07b",
  info: "#8b9bab",
};

function Sev({ severity }: { severity: string }) {
  return (
    <span
      style={{
        color: sevColor[severity] ?? "#8b9bab",
        border: `1px solid ${sevColor[severity] ?? "#8b9bab"}`,
        borderRadius: 999,
        padding: "1px 8px",
        fontSize: 11,
        fontWeight: 700,
        textTransform: "uppercase",
        letterSpacing: "0.06em",
        whiteSpace: "nowrap",
      }}
    >
      {severity}
    </span>
  );
}

export const VerdictBanner = defineComponent({
  name: "VerdictBanner",
  description:
    "Dataset audit verdict header. verdict is issues_found, clean_within_checked_scope or not_validated. Use first on an overview screen.",
  props: z.object({
    verdict: z.enum(["issues_found", "clean_within_checked_scope", "not_validated"]),
    headline: z.string(),
    detail: z.string(),
  }),
  component: ({ props }) => {
    const color =
      props.verdict === "issues_found"
        ? "#f76b15"
        : props.verdict === "clean_within_checked_scope"
          ? "#46a758"
          : "#e5484d";
    return (
      <div style={{ ...card, borderLeft: `5px solid ${color}` }}>
        <div style={{ ...label, color }}>{props.verdict.replaceAll("_", " ")}</div>
        <div style={{ fontSize: 22, fontWeight: 750, lineHeight: 1.2, margin: "4px 0" }}>
          {props.headline}
        </div>
        <div style={{ opacity: 0.85 }}>{props.detail}</div>
      </div>
    );
  },
});

export const StatGrid = defineComponent({
  name: "StatGrid",
  description:
    "Grid of headline numbers. stats items: label, value (string, pre-formatted), hint (short context). 3-6 stats.",
  props: z.object({
    stats: z.array(
      z.object({ label: z.string(), value: z.string(), hint: z.string().optional() }),
    ),
  }),
  component: ({ props }) => (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(auto-fit, minmax(130px, 1fr))`,
        gap: 10,
      }}
    >
      {props.stats.map((s, i) => (
        <div key={i} style={card}>
          <div style={label}>{s.label}</div>
          <div style={{ fontSize: 26, fontWeight: 800, lineHeight: 1.15 }}>{s.value}</div>
          {s.hint ? <div style={{ fontSize: 12.5, opacity: 0.75 }}>{s.hint}</div> : null}
        </div>
      ))}
    </div>
  ),
});

export const IssueGroups = defineComponent({
  name: "IssueGroups",
  description:
    "Issue counts grouped by type, worst first. groups items: label (human name), count, severity, meaning (one line on why it matters).",
  props: z.object({
    groups: z.array(
      z.object({
        label: z.string(),
        count: z.number(),
        severity: z.enum(["high", "medium", "low", "info"]),
        meaning: z.string(),
      }),
    ),
  }),
  component: ({ props }) => {
    const max = Math.max(1, ...props.groups.map((g) => g.count));
    return (
      <div style={{ ...card, display: "grid", gap: 12 }}>
        {props.groups.map((g, i) => (
          <div key={i}>
            <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
              <strong>{g.label}</strong>
              <Sev severity={g.severity} />
              <span style={{ marginLeft: "auto", fontWeight: 800, fontSize: 18 }}>
                {g.count.toLocaleString("en-US")}
              </span>
            </div>
            <div
              style={{
                height: 7,
                borderRadius: 99,
                background: "rgba(128,128,128,0.22)",
                margin: "5px 0",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: `${Math.max(2, (g.count / max) * 100)}%`,
                  height: "100%",
                  background: sevColor[g.severity],
                }}
              />
            </div>
            <div style={{ fontSize: 13, opacity: 0.82 }}>{g.meaning}</div>
          </div>
        ))}
      </div>
    );
  },
});

export const IssueEvidence = defineComponent({
  name: "IssueEvidence",
  description:
    "One concrete issue with its evidence, hypothesis and next step, exactly as the lookout inspect tool reports it. evidence is a short formatted string with the key measurements.",
  props: z.object({
    title: z.string(),
    severity: z.enum(["high", "medium", "low", "info"]),
    message: z.string(),
    evidence: z.string(),
    hypothesis: z.string(),
    nextStep: z.string(),
  }),
  component: ({ props }) => (
    <div style={{ ...card, display: "grid", gap: 8 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <strong style={{ fontSize: 16 }}>{props.title}</strong>
        <Sev severity={props.severity} />
      </div>
      <div>{props.message}</div>
      <div
        style={{
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          fontSize: 12.5,
          background: "rgba(0,0,0,0.22)",
          borderRadius: 10,
          padding: "9px 11px",
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
        }}
      >
        {props.evidence}
      </div>
      <div style={{ fontSize: 13.5 }}>
        <span style={label}>Hypothesis&nbsp;&nbsp;</span>
        <span style={{ opacity: 0.9 }}>{props.hypothesis}</span>
      </div>
      <div style={{ fontSize: 13.5 }}>
        <span style={label}>Next step&nbsp;&nbsp;</span>
        <span style={{ opacity: 0.9 }}>{props.nextStep}</span>
      </div>
    </div>
  ),
});

export const ClassBalance = defineComponent({
  name: "ClassBalance",
  description:
    "Annotation count per class as bars. classes items: name, count, share (percent 0-100).",
  props: z.object({
    classes: z.array(
      z.object({ name: z.string(), count: z.number(), share: z.number() }),
    ),
  }),
  component: ({ props }) => (
    <div style={{ ...card, display: "grid", gap: 10 }}>
      {props.classes.map((c, i) => (
        <div key={i}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
            <strong>{c.name}</strong>
            <span style={{ opacity: 0.85 }}>
              {c.count.toLocaleString("en-US")} · {c.share.toFixed(1)}%
            </span>
          </div>
          <div
            style={{
              height: 9,
              borderRadius: 99,
              background: "rgba(128,128,128,0.22)",
              overflow: "hidden",
              marginTop: 4,
            }}
          >
            <div
              style={{
                width: `${Math.min(100, Math.max(1, c.share))}%`,
                height: "100%",
                background: "#4f9cf9",
              }}
            />
          </div>
        </div>
      ))}
    </div>
  ),
});

export const RepairPlan = defineComponent({
  name: "RepairPlan",
  description:
    "Non-destructive repair plan (dry-run): nothing is edited. steps items: action, count (annotations/images affected), detail.",
  props: z.object({
    steps: z.array(
      z.object({ action: z.string(), count: z.number(), detail: z.string() }),
    ),
  }),
  component: ({ props }) => (
    <div style={{ ...card, display: "grid", gap: 12 }}>
      <div style={label}>Repair plan · dry-run, nothing edited</div>
      {props.steps.map((s, i) => (
        <div key={i} style={{ display: "flex", gap: 12 }}>
          <div
            style={{
              width: 26,
              height: 26,
              borderRadius: 99,
              border: "1px solid rgba(128,128,128,0.5)",
              display: "grid",
              placeItems: "center",
              fontWeight: 700,
              flexShrink: 0,
            }}
          >
            {i + 1}
          </div>
          <div>
            <strong>{s.action}</strong>{" "}
            <span style={{ opacity: 0.75 }}>· {s.count.toLocaleString("en-US")} affected</span>
            <div style={{ fontSize: 13.5, opacity: 0.87 }}>{s.detail}</div>
          </div>
        </div>
      ))}
    </div>
  ),
});

export const lookoutComponents = [
  VerdictBanner,
  StatGrid,
  IssueGroups,
  IssueEvidence,
  ClassBalance,
  RepairPlan,
];
