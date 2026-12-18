# Spyglass Lookout Explorer

**Ask about a visual dataset, get the screen — not a wall of text.**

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

MIT. Spyglass Lookout is MIT as well.
