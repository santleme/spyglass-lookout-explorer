"use client";

/**
 * Domain components the model composes into dataset-audit screens.
 * These are the new OpenUI layer built for Burn The Chat; the data behind
 * them comes from Spyglass Lookout scans (see src/lib/lookout.ts).
 *
 * The generated screen is interactive, not a report: issue groups expand
 * into real evidence cases (fetched from /api/evidence, no extra model
 * call), each case shows the actual frame with the flagged box drawn on
 * it, a proposed fix, and a decision the judge can make on the spot.
 */
import { defineComponent } from "@openuidev/react-lang";
import { useState } from "react";
import { z } from "zod";

import {
  boxGeometry,
  decisionSummary,
  inferIssueType,
  parseAnnotationId,
  type Decision,
} from "@/lib/evidence-ui";
import type { EvidenceCase } from "@/lib/lookout";

const card: React.CSSProperties = {
  border: "1px solid rgba(150,150,160,0.28)",
  borderRadius: 18,
  padding: "20px 22px",
  background:
    "linear-gradient(160deg, rgba(255,255,255,0.055), rgba(128,128,128,0.045) 55%, rgba(247,107,21,0.05))",
  boxShadow: "0 18px 44px rgba(0,0,0,0.22), inset 0 1px 0 rgba(255,255,255,0.07)",
};
const label: React.CSSProperties = {
  fontSize: 11,
  letterSpacing: "0.14em",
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
const chipBtn = (active: boolean): React.CSSProperties => ({
  border: `1px solid ${active ? "#4f9cf9" : "rgba(128,128,128,0.5)"}`,
  background: active ? "rgba(79,156,249,0.18)" : "transparent",
  color: "inherit",
  borderRadius: 999,
  padding: "4px 12px",
  fontSize: 12.5,
  fontWeight: 650,
  cursor: "pointer",
});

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

async function fetchCases(type: string): Promise<EvidenceCase[]> {
  const res = await fetch(`/api/evidence?type=${encodeURIComponent(type)}`);
  if (!res.ok) throw new Error(`evidence ${res.status}`);
  const data = (await res.json()) as { cases: EvidenceCase[] };
  return data.cases;
}

/** Real frame with the flagged box drawn on it; click toggles a 3x zoom. */
function EvidenceImage({ c }: { c: EvidenceCase }) {
  const [zoom, setZoom] = useState(false);
  if (!c.imageUrl) {
    return (
      <div
        style={{
          border: "1px dashed rgba(128,128,128,0.5)",
          borderRadius: 10,
          padding: "10px 12px",
          fontSize: 12.5,
          opacity: 0.8,
        }}
      >
        No frame shipped for this dataset — geometry evidence below is from the scan.
      </div>
    );
  }
  const geo = c.bbox && c.frame ? boxGeometry(c.bbox, c.frame) : null;
  return (
    <figure style={{ margin: 0, display: "grid", gap: 5 }}>
      <button
        type="button"
        onClick={() => setZoom((v) => !v)}
        title={zoom ? "Click to zoom out" : "Click to zoom into the flagged box"}
        style={{
          position: "relative",
          display: "block",
          width: "100%",
          padding: 0,
          border: "1px solid rgba(128,128,128,0.4)",
          borderRadius: 10,
          overflow: "hidden",
          cursor: zoom ? "zoom-out" : "zoom-in",
          background: "#000",
        }}
      >
        <span
          style={{
            display: "block",
            position: "relative",
            transform: zoom ? "scale(3)" : "scale(1)",
            transformOrigin: geo ? `${geo.originX}% ${geo.originY}%` : "50% 50%",
            transition: "transform 0.35s ease",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={c.imageUrl}
            alt={`Real dataset frame ${c.imageName ?? ""} with the flagged annotation box`}
            style={{ display: "block", width: "100%", height: "auto" }}
          />
          {geo ? (
            <span
              aria-hidden
              style={{
                position: "absolute",
                left: `${geo.left}%`,
                top: `${geo.top}%`,
                width: `${Math.max(geo.width, 0.8)}%`,
                height: `${Math.max(geo.height, 1.2)}%`,
                border: "2px solid #ff3b30",
                boxShadow: "0 0 0 1px rgba(0,0,0,0.55), inset 0 0 0 1px rgba(0,0,0,0.35)",
                boxSizing: "border-box",
              }}
            />
          ) : null}
        </span>
        <span
          style={{
            position: "absolute",
            right: 8,
            bottom: 8,
            background: "rgba(0,0,0,0.68)",
            color: "#fff",
            borderRadius: 999,
            padding: "2px 10px",
            fontSize: 11.5,
            fontWeight: 650,
          }}
        >
          {zoom ? "Tap to zoom out" : "Tap to zoom into the box"}
        </span>
      </button>
      <figcaption style={{ fontSize: 11.5, opacity: 0.7 }}>
        {c.imageName}
        {geo?.clipped ? " · red box is clipped by the frame edge — the overflow is the finding" : ""}
        {" · "}frame: “Walking in BRISTOL” by POPtravel, CC BY 3.0
      </figcaption>
    </figure>
  );
}

function DecisionBar({
  value,
  onChange,
}: {
  value: Decision | undefined;
  onChange: (d: Decision | undefined) => void;
}) {
  const options: { key: Decision; text: string }[] = [
    { key: "accepted", text: "Accept fix" },
    { key: "flagged", text: "Flag for review" },
    { key: "ignored", text: "Ignore" },
  ];
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
      <span style={label}>Your call</span>
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          aria-pressed={value === o.key}
          onClick={() => onChange(value === o.key ? undefined : o.key)}
          className="lookout-chip" style={chipBtn(value === o.key)}
        >
          {value === o.key ? "✓ " : ""}
          {o.text}
        </button>
      ))}
      {value ? (
        <span style={{ fontSize: 12.5, opacity: 0.85 }}>
          Decision recorded on this screen — nothing is edited in the dataset.
        </span>
      ) : null}
    </div>
  );
}

function CaseCard({
  c,
  decision,
  onDecision,
}: {
  c: EvidenceCase;
  decision: Decision | undefined;
  onDecision: (d: Decision | undefined) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div
      style={{
        border: "1px solid rgba(150,150,160,0.26)",
        borderRadius: 16,
        padding: "16px 18px",
        boxShadow: "0 12px 32px rgba(0,0,0,0.18)",
        display: "grid",
        gap: 9,
        background: "rgba(128,128,128,0.05)",
      }}
    >
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <strong style={{ fontSize: 14.5 }}>
          {c.annotationId ? `Annotation #${c.annotationId}` : c.imageName ?? "Case"}
        </strong>
        <Sev severity={c.severity} />
        {decision ? (
          <span style={{ marginLeft: "auto", fontSize: 12.5, fontWeight: 700 }}>
            {decision === "accepted"
              ? "✓ fix accepted"
              : decision === "flagged"
                ? "⚑ flagged for review"
                : "— ignored"}
          </span>
        ) : null}
      </div>
      <EvidenceImage c={c} />
      <div style={{ fontSize: 13.5 }}>{c.message}</div>
      <div
        style={{
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          fontSize: 12,
          background: "rgba(0,0,0,0.22)",
          borderRadius: 8,
          padding: "7px 10px",
          wordBreak: "break-word",
        }}
      >
        {c.detail}
      </div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="lookout-chip" style={{ ...chipBtn(open), justifySelf: "start" }}
      >
        {open ? "Hide hypothesis & fix" : "Hypothesis & proposed fix"}
      </button>
      {open ? (
        <div style={{ display: "grid", gap: 7, fontSize: 13.5 }}>
          <div>
            <span style={label}>Hypothesis&nbsp;&nbsp;</span>
            <span style={{ opacity: 0.92 }}>{c.hypothesis}</span>
          </div>
          <div>
            <span style={label}>Proposed fix&nbsp;&nbsp;</span>
            <span style={{ opacity: 0.92 }}>{c.fix}</span>
          </div>
        </div>
      ) : null}
      <DecisionBar value={decision} onChange={onDecision} />
    </div>
  );
}

function useDecisions() {
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const set = (id: string, d: Decision | undefined) =>
    setDecisions((prev) => {
      const next = { ...prev };
      if (d) next[id] = d;
      else delete next[id];
      return next;
    });
  return { decisions, set };
}

function DecisionSummary({ decisions }: { decisions: Record<string, Decision> }) {
  const s = decisionSummary(decisions);
  if (s.total === 0) return null;
  return (
    <div style={{ fontSize: 13, fontWeight: 650 }}>
      {s.total} decision{s.total === 1 ? "" : "s"} made on this screen: {s.accepted}{" "}
      fix{s.accepted === 1 ? "" : "es"} accepted · {s.flagged} flagged · {s.ignored}{" "}
      ignored. Ask for the repair plan to turn accepted fixes into steps.
    </div>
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
      <div className="lookout-card" style={{ ...card, borderLeft: `5px solid ${color}` }}>
        <div style={{ ...label, color }}>{props.verdict.replaceAll("_", " ")}</div>
        <div style={{ fontSize: 27, fontWeight: 800, lineHeight: 1.12, letterSpacing: "-0.02em", margin: "4px 0" }}>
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
        <div key={i} className="lookout-card" style={{ ...card, animationDelay: `${i * 70}ms` }}>
          <div style={label}>{s.label}</div>
          <div style={{ fontSize: 34, fontWeight: 800, lineHeight: 1.08, letterSpacing: "-0.025em" }}>{s.value}</div>
          {s.hint ? <div style={{ fontSize: 12.5, opacity: 0.75 }}>{s.hint}</div> : null}
        </div>
      ))}
    </div>
  ),
});

type IssueGroup = {
  label: string;
  type?: string;
  count: number;
  severity: "high" | "medium" | "low" | "info";
  meaning: string;
};

function IssueGroupsView({ props }: { props: { groups: IssueGroup[] } }) {
    const [filter, setFilter] = useState<string>("all");
    const [openType, setOpenType] = useState<string | null>(null);
    const [cases, setCases] = useState<Record<string, EvidenceCase[]>>({});
    const [loading, setLoading] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const { decisions, set } = useDecisions();
    const max = Math.max(1, ...props.groups.map((g) => g.count));
    const severities = ["all", ...new Set(props.groups.map((g) => g.severity))];
    const visible = props.groups.filter(
      (g) => filter === "all" || g.severity === filter,
    );

    async function toggle(type: string | null) {
      if (!type) return;
      if (openType === type) {
        setOpenType(null);
        return;
      }
      setOpenType(type);
      if (!cases[type]) {
        setLoading(type);
        setError(null);
        try {
          const fetched = await fetchCases(type);
          setCases((prev) => ({ ...prev, [type]: fetched }));
        } catch {
          setError("Could not load evidence cases. The counts above still stand.");
        } finally {
          setLoading(null);
        }
      }
    }

    return (
      <div className="lookout-card" style={{ ...card, display: "grid", gap: 14 }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <span style={label}>Filter</span>
          {severities.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={filter === s}
              onClick={() => setFilter(s)}
              className="lookout-chip" style={chipBtn(filter === s)}
            >
              {s === "all" ? "All severities" : s}
            </button>
          ))}
          <span style={{ marginLeft: "auto", fontSize: 12.5, opacity: 0.8 }}>
            Tap a group to inspect real cases ↓
          </span>
        </div>
        {visible.map((g, i) => {
          const type = g.type ?? inferIssueType(g.label);
          const open = type !== null && openType === type;
          return (
            <div key={i} style={{ display: "grid", gap: 10 }}>
              <button
                type="button"
                onClick={() => void toggle(type)}
                aria-expanded={open}
                className="lookout-group"
                style={{
                  textAlign: "left",
                  background: open ? "rgba(79,156,249,0.1)" : "transparent",
                  border: `1px solid ${open ? "rgba(79,156,249,0.55)" : "transparent"}`,
                  borderRadius: 10,
                  padding: "8px 10px",
                  margin: "-8px -10px",
                  color: "inherit",
                  cursor: type ? "pointer" : "default",
                  font: "inherit",
                }}
              >
                <span
                  style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}
                >
                  <strong>{g.label}</strong>
                  <Sev severity={g.severity} />
                  <span style={{ fontSize: 12.5, opacity: 0.75 }}>
                    {open ? "▾ inspecting" : "▸ inspect cases"}
                  </span>
                  <span style={{ marginLeft: "auto", fontWeight: 800, fontSize: 18 }}>
                    {g.count.toLocaleString("en-US")}
                  </span>
                </span>
                <span
                  style={{
                    display: "block",
                    height: 7,
                    borderRadius: 99,
                    background: "rgba(128,128,128,0.22)",
                    margin: "5px 0",
                    overflow: "hidden",
                  }}
                >
                  <span
                    style={{
                      display: "block",
                      transition: "width 0.7s cubic-bezier(0.22,1,0.36,1)",
                      width: `${Math.max(2, (g.count / max) * 100)}%`,
                      height: "100%",
                      background: `linear-gradient(90deg, ${sevColor[g.severity]}, #ffb224)`,
                    }}
                  />
                </span>
                <span style={{ display: "block", fontSize: 13, opacity: 0.82 }}>
                  {g.meaning}
                </span>
              </button>
              {open ? (
                <div style={{ display: "grid", gap: 10 }}>
                  {loading === type ? (
                    <div style={{ fontSize: 13, opacity: 0.8 }}>
                      Loading worst cases from the scan…
                    </div>
                  ) : error ? (
                    <div style={{ fontSize: 13 }}>{error}</div>
                  ) : (cases[type ?? ""] ?? []).length === 0 ? (
                    <div style={{ fontSize: 13, opacity: 0.8 }}>
                      No example cases stored for this type.
                    </div>
                  ) : (
                    (cases[type ?? ""] ?? []).map((c) => (
                      <CaseCard
                        key={c.id}
                        c={c}
                        decision={decisions[c.id]}
                        onDecision={(d) => set(c.id, d)}
                      />
                    ))
                  )}
                </div>
              ) : null}
            </div>
          );
        })}
        <DecisionSummary decisions={decisions} />
      </div>
    );
}

export const IssueGroups = defineComponent({
  name: "IssueGroups",
  description:
    "Issue counts grouped by type, worst first. groups items: label (human name), type (scan issue type, e.g. out_of_bounds_annotation), count, severity, meaning (one line on why it matters). Groups are clickable in the UI: tapping one expands real evidence cases with frames, proposed fixes and decisions.",
  props: z.object({
    groups: z.array(
      z.object({
        label: z.string(),
        type: z.string().optional(),
        count: z.number(),
        severity: z.enum(["high", "medium", "low", "info"]),
        meaning: z.string(),
      }),
    ),
  }),
  component: IssueGroupsView,
});

type IssueEvidenceProps = {
  title: string;
  severity: "high" | "medium" | "low" | "info";
  message: string;
  evidence: string;
  hypothesis: string;
  nextStep: string;
};

function IssueEvidenceView({ props }: { props: IssueEvidenceProps }) {
    const [caseData, setCaseData] = useState<EvidenceCase | null>(null);
    const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
    const [decision, setDecision] = useState<Decision | undefined>(undefined);
    const type = inferIssueType(`${props.title} ${props.message}`);

    async function inspect() {
      if (!type || state === "loading") return;
      setState("loading");
      try {
        const cases = await fetchCases(type);
        const wanted = parseAnnotationId(`${props.title} ${props.evidence}`);
        setCaseData(
          cases.find((c) => wanted !== null && c.annotationId === wanted) ??
            cases[0] ??
            null,
        );
        setState("done");
      } catch {
        setState("error");
      }
    }

    return (
      <div className="lookout-card" style={{ ...card, display: "grid", gap: 11 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <strong style={{ fontSize: 16 }}>{props.title}</strong>
          <Sev severity={props.severity} />
          {decision ? (
            <span style={{ marginLeft: "auto", fontSize: 12.5, fontWeight: 700 }}>
              {decision === "accepted"
                ? "✓ fix accepted"
                : decision === "flagged"
                  ? "⚑ flagged for review"
                  : "— ignored"}
            </span>
          ) : null}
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
        {state === "done" && caseData ? (
          <>
            <EvidenceImage c={caseData} />
            <div style={{ fontSize: 13.5 }}>
              <span style={label}>Proposed fix&nbsp;&nbsp;</span>
              <span style={{ opacity: 0.92 }}>{caseData.fix}</span>
            </div>
          </>
        ) : type ? (
          <button
            type="button"
            onClick={() => void inspect()}
            className="lookout-chip" style={{ ...chipBtn(false), justifySelf: "start" }}
          >
            {state === "loading"
              ? "Loading the real frame…"
              : state === "error"
                ? "Frame failed to load — tap to retry"
                : "👁 See it on the real frame"}
          </button>
        ) : null}
        <div style={{ fontSize: 13.5 }}>
          <span style={label}>Hypothesis&nbsp;&nbsp;</span>
          <span style={{ opacity: 0.9 }}>{props.hypothesis}</span>
        </div>
        <div style={{ fontSize: 13.5 }}>
          <span style={label}>Next step&nbsp;&nbsp;</span>
          <span style={{ opacity: 0.9 }}>{props.nextStep}</span>
        </div>
        <DecisionBar value={decision} onChange={setDecision} />
      </div>
    );
}

export const IssueEvidence = defineComponent({
  name: "IssueEvidence",
  description:
    "One concrete issue with its evidence, hypothesis and next step, exactly as the lookout inspect tool reports it. evidence is a short formatted string with the key measurements. The card is interactive: the judge can open the real frame with the flagged box, see the proposed fix and record a decision.",
  props: z.object({
    title: z.string(),
    severity: z.enum(["high", "medium", "low", "info"]),
    message: z.string(),
    evidence: z.string(),
    hypothesis: z.string(),
    nextStep: z.string(),
  }),
  component: IssueEvidenceView,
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
    <div className="lookout-card" style={{ ...card, display: "grid", gap: 12 }}>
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

type RepairStep = { action: string; count: number; detail: string };

function RepairPlanView({ props }: { props: { steps: RepairStep[] } }) {
    const [checked, setChecked] = useState<Record<number, boolean>>({});
    const done = props.steps.filter((_, i) => checked[i]).length;
    const affected = props.steps
      .filter((_, i) => checked[i])
      .reduce((sum, s) => sum + s.count, 0);
    return (
      <div className="lookout-card" style={{ ...card, display: "grid", gap: 14 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
          <span style={label}>Repair plan · dry-run, nothing edited</span>
          <span style={{ marginLeft: "auto", fontSize: 13, fontWeight: 650 }}>
            {done}/{props.steps.length} steps in your plan
            {done > 0 ? ` · ${affected.toLocaleString("en-US")} affected` : ""}
          </span>
        </div>
        <div
          style={{
            height: 7,
            borderRadius: 99,
            background: "rgba(128,128,128,0.22)",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: `${props.steps.length ? (done / props.steps.length) * 100 : 0}%`,
              height: "100%",
              background: "#46a758",
              transition: "width 0.25s ease",
            }}
          />
        </div>
        {props.steps.map((s, i) => (
          <label
            key={i}
            style={{
              display: "flex",
              gap: 12,
              cursor: "pointer",
              opacity: checked[i] ? 1 : 0.88,
            }}
          >
            <input
              type="checkbox"
              checked={Boolean(checked[i])}
              onChange={(e) =>
                setChecked((prev) => ({ ...prev, [i]: e.target.checked }))
              }
              style={{ width: 18, height: 18, marginTop: 2, flexShrink: 0 }}
            />
            <span>
              <strong style={{ textDecoration: checked[i] ? "line-through" : "none" }}>
                {s.action}
              </strong>{" "}
              <span style={{ opacity: 0.75 }}>
                · {s.count.toLocaleString("en-US")} affected
              </span>
              <span style={{ display: "block", fontSize: 13.5, opacity: 0.87 }}>
                {s.detail}
              </span>
            </span>
          </label>
        ))}
        <div style={{ fontSize: 12.5, opacity: 0.8 }}>
          Tap steps to build your plan. Applying it is one lookout command per step,
          outside this demo.
        </div>
      </div>
    );
}

export const RepairPlan = defineComponent({
  name: "RepairPlan",
  description:
    "Non-destructive repair plan (dry-run): nothing is edited. steps items: action, count (annotations/images affected), detail. Steps are checkable in the UI so the judge can build their own plan.",
  props: z.object({
    steps: z.array(
      z.object({ action: z.string(), count: z.number(), detail: z.string() }),
    ),
  }),
  component: RepairPlanView,
});

export const lookoutComponents = [
  VerdictBanner,
  StatGrid,
  IssueGroups,
  IssueEvidence,
  ClassBalance,
  RepairPlan,
];
