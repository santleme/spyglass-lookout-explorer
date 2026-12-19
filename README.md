# Spyglass Lookout Explorer

**Live demo: [spyglass-lookout-explorer.vercel.app](https://spyglass-lookout-explorer.vercel.app)**
— read-only over the Bristol sample, no account or key needed. Ask it a
question and watch the screen get generated.

> Don't read a report about what's wrong with your dataset. See it,
> inspect it, and decide what to do next.

The generated screen is interactive, not a report: tap an issue group to
expand the worst real cases — the actual frame with the flagged box drawn
on it (tap again to zoom into the box), the hypothesis, a proposed fix,
and an accept / flag / ignore decision recorded on screen. Filter by
severity, open evidence on the real frame, and check repair steps into
your own plan. Clicks are served from the scan data, with no extra model
call. Bristol frames: "Walking in BRISTOL" by POPtravel, CC BY 3.0.

![Audit verdict screen generated for the Bristol sample](docs/screenshots/audit-verdict.png)

*Generated screen, real data: "Audit this dataset" over the public Bristol
pedestrians sample — 760 flagged issues in 900 images, 759 low severity and
1 medium. Flagged is not the same as confirmed error; severity stays honest
on screen.*

Lookout Explorer is a generative-UI surface over
[Spyglass Lookout](https://github.com/santleme/spyglass-lookout), the
open-source CLI + agent skill that audits COCO/YOLO datasets for bugs:
out-of-bounds boxes, annotations too small to verify, empty images, split
leakage, class imbalance. Instead of returning prose, the model calls
Lookout operations and composes the answer as a screen — verdict banner,
stat grid, issue groups, evidence cards, class balance, repair plan — using
[OpenUI](https://openui.com) Lang and a component library built for dataset
audits. Each question produces a different screen.

The loaded sample is the public Bristol pedestrians dataset, scanned by the
real `lookout scan --json` CLI: 900 images, 5,023 annotations, 760 issues
(759 low, 1 medium). Aggregates and worst-case examples are in
`src/data/bristol.json` with their provenance; every number on screen comes
from a Lookout tool result, never from the model's imagination.

Built for the Burn The Chat OpenUI Buildathon (Application track),
December 2026.

## Why this exists: the user is an agent

Lookout's users are other people's AI agents. A coding agent (Muse,
Claude Code, Codex) installs the Lookout skill, runs the audit inside the
repo it is already working in, and acts on structured findings — no
dashboard, no human clicking through charts. That is not a hypothesis:
the first external user, Gustavo Borges, needed to validate an extensive
pair of image datasets and had his own agent install Lookout from the
public repo and audit Carparts-Seg end to end (3,833 images, 32,658
polygons: scan, investigation, cleaned copy, re-scan). He agreed to be
cited and said he would reuse it.

Explorer is the human-facing surface over the same operations. When a
person does need to look — a founder, a reviewer, a judge — the answer
should be the screen that fits the question, not a JSON dump or a wall of
text. Different questions, different interfaces:

![Worst out-of-bounds evidence card with measurements](docs/screenshots/worst-evidence.png)

*"Show me the worst out-of-bounds evidence, with measurements" — one
evidence card, exact geometry, severity kept at low.*

![Repair plan screen](docs/screenshots/repair-plan.png)

*"What would you fix first?" — a prioritised, dry-run repair plan. Nothing
is edited until a human or agent applies it.*

## What is reused, what is new

Honest disclosure:

- **Existing (before this week):** Spyglass Lookout itself — the CLI, its
  scan/inspect/repair operations, and the Bristol scan data. Lookout is a
  separate open-source project (MIT) and is not modified by this repo.
- **New this week:** this app — the OpenUI component library for dataset
  audits (`src/lib/lookout-components.tsx`), the tool wiring
  (`src/lib/tools.ts`, `src/lib/lookout.ts`), the slim prompt library
  (`src/lib/library.ts`), and the chat surface.

## Run it

```bash
npm install
npx @openuidev/cli generate-api-key   # signs you in, writes THESYS_API_KEY to .env
npm run dev
```

Open http://localhost:3000 and ask "Audit this dataset".

The default model route is OpenUI Gateway with a free model
(`google/gemini-4-hydrogen-free`); the model calls the Lookout tools itself.
Any other OpenAI-compatible endpoint works via env:

```bash
MODEL_BASE_URL=https://your-endpoint/v1 MODEL_API_KEY=... MODEL_ID=... npm run dev
```

On endpoints that reject tool definitions (measured on one anonymous free
lane), the server runs the Lookout operation the question needs and hands
the model the real result as context; the screen is still composed by the
model from that data. Set `MODEL_TOOLS=1` for endpoints that accept tool
definitions. See `src/app/api/chat/route.ts`.

## Public demo mode

`DEMO_READONLY=1` turns the app into a read-only public demo over the
Bristol sample: uploads are disabled (the upload route answers 403 and the
UI says so), and the chat route rate-limits each IP to 20 questions per
10 minutes. That is the mode a public deployment runs in.

## Bring your own dataset

Upload a COCO JSON from the sidebar. The server runs the real Lookout CLI
on it (`lookout scan --json`, 25 MB cap) and the uploaded scan becomes the
dataset under audit for your session. Requires the CLI on PATH or
`LOOKOUT_BIN=/path/to/lookout`:

```bash
pip install git+https://github.com/santleme/spyglass-lookout
```

## How it works

1. `src/lib/library.ts` defines the component library: a slim layout subset
   plus six dataset components. `npm run generate` compiles it to
   `src/generated/spec.json` for the server prompt (runs before `dev`).
2. The system prompt is generated from the library, so the model can only
   compose screens from components that exist.
3. `src/lib/tools.ts` exposes Lookout operations (`lookout_scan`,
   `lookout_issues`, `lookout_classes`, `lookout_repair`) as model tools.
4. The model streams OpenUI Lang; the browser renders it progressively with
   the same library.

Severity honesty is part of the product: low means probably fine or
unverifiable, not an error, and the prompt forbids upgrading it in words.
Tiny annotations are a verification limit, not proven defects.

## License

MIT — see [LICENSE](LICENSE). Spyglass Lookout is MIT as well.
