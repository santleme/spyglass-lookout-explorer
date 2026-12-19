"use client";

import { library } from "@/lib/library";
import { useRef, useState } from "react";
import { STARTERS } from "@/lib/starters";
import { ThemeProvider } from "@openuidev/intelligent-ui-library";
import {
  AgentInterface,
  fetchLLM,
  useThemeModePreference,
  vercelAIAdapter,
  vercelAIMessageFormat,
} from "@openuidev/react-ui";

export default function ExplorerChat({ demoReadonly = false }: { demoReadonly?: boolean }) {
  const { setPreference, mode } = useThemeModePreference();
  const fileRef = useRef<HTMLInputElement>(null);
  const [dataset, setDataset] = useState("Bristol pedestrians (public sample)");
  const [uploadState, setUploadState] = useState<string | null>(null);

  async function onUpload(file: File) {
    setUploadState(`Scanning ${file.name} with lookout…`);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || `Upload failed (${res.status})`);
      setDataset(data.dataset);
      setUploadState(
        `${data.images} images · ${data.annotations} annotations · ${data.total_issues} issues. Ask for the audit.`,
      );
    } catch (error) {
      setUploadState(error instanceof Error ? error.message : String(error));
    }
  }
  // The route returns the AI SDK's native UIMessage stream, so the browser
  // decodes it with the SDK's own adapter and message format.
  const llm = fetchLLM({
    url: "/api/chat",
    streamAdapter: vercelAIAdapter(),
    messageFormat: vercelAIMessageFormat,
  });

  return (
    <ThemeProvider mode={mode}>
      <AgentInterface
        llm={llm}
        componentLibrary={library}
        agentName="Spyglass Lookout Explorer"
        theme={{ mode }}
        starters={STARTERS}
      >
        <AgentInterface.SidebarHeader agentName="Lookout Explorer" />
        <AgentInterface.SidebarFooter>
          <div style={{ display: "grid", gap: 6, padding: "0 4px" }}>
            <div style={{ fontSize: 12, opacity: 0.75 }}>
              Dataset: <strong>{dataset}</strong>
            </div>
            {demoReadonly ? (
              <div style={{ fontSize: 12, opacity: 0.8 }}>
                Public read-only demo on the Bristol sample. Uploads are disabled here;
                run the repo locally to audit your own COCO dataset.
              </div>
            ) : null}
            <button
              type="button"
              disabled={demoReadonly}
              onClick={() => fileRef.current?.click()}
              style={{
                border: "1px solid rgba(128,128,128,0.45)",
                borderRadius: 10,
                padding: "7px 10px",
                background: "transparent",
                color: "inherit",
                cursor: demoReadonly ? "not-allowed" : "pointer",
                opacity: demoReadonly ? 0.55 : 1,
                fontSize: 13,
              }}
            >
              {demoReadonly ? "Upload disabled in demo" : "Upload COCO JSON"}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void onUpload(file);
                e.target.value = "";
              }}
            />
            {uploadState ? (
              <div style={{ fontSize: 12, opacity: 0.8 }}>{uploadState}</div>
            ) : null}
            <AgentInterface.ThemeModeToggle mode={mode} onModeChange={setPreference} />
          </div>
        </AgentInterface.SidebarFooter>
        <AgentInterface.Welcome
          title="Your dataset has bugs. Ask, get the screen."
          description="Don't read a report about what's wrong with your dataset. See it, inspect it, and decide what to do next."
          starterVariant="card"
        />
      </AgentInterface>
    </ThemeProvider>
  );
}
