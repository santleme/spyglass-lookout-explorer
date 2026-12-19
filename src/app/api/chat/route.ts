import librarySpec from "@/generated/spec.json";
import { createOpenAI } from "@ai-sdk/openai";
import { generateSystemPrompt } from "@openuidev/lang-core";
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  stepCountIs,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";

import { contextForQuestion } from "@/lib/lookout";
import { scanForSession, sessionIdFromCookieHeader } from "@/lib/session";
import { makeTools } from "@/lib/tools";

// The generated spec carries the library and its prompt options; generateSystemPrompt takes them separately.
const { promptOptions, ...library } = librarySpec;

export const runtime = "nodejs";

// Simple in-memory per-IP rate limit: enough to keep a public demo from
// being drained, not a substitute for edge rate limiting.
const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const hits = new Map<string, number[]>();

function rateLimited(req: Request): boolean {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= RATE_LIMIT) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  return false;
}

/**
 * Model provider, OpenAI-compatible:
 * - Default: OpenUI Gateway (https://api.thesys.dev/v1) with a free model.
 *   Set THESYS_API_KEY (`npx @openuidev/cli generate-api-key` signs you in
 *   and writes it to .env).
 * - Any other OpenAI-compatible endpoint: set MODEL_BASE_URL, MODEL_API_KEY
 *   and MODEL_ID. Used for free-tier development without a Thesys account.
 */
function provider() {
  const baseURL = process.env.MODEL_BASE_URL || "https://api.thesys.dev/v1";
  const apiKey = process.env.MODEL_API_KEY || process.env.THESYS_API_KEY || "";
  const modelId = process.env.MODEL_ID || "google/gemini-4-hydrogen-free";
  const needsKey = !process.env.MODEL_BASE_URL; // anonymous free lanes exist off-Gateway
  return { baseURL, apiKey, modelId, needsKey };
}

export async function POST(req: Request) {
  if (rateLimited(req)) {
    return Response.json(
      {
        error: {
          message:
            "Rate limit reached for this demo (20 questions per 10 minutes). Please wait a bit and ask again.",
        },
      },
      { status: 429 },
    );
  }
  const { messages } = (await req.json()) as { messages?: UIMessage[] };

  if (!Array.isArray(messages) || messages.length === 0) {
    return badRequest("messages must be a non-empty UIMessage[]");
  }

  const { baseURL, apiKey, modelId, needsKey } = provider();
  if (needsKey && !apiKey) {
    return Response.json(
      {
        error: {
          message:
            "No model key configured. Run `npx @openuidev/cli generate-api-key` to sign in and write THESYS_API_KEY to .env (free models included), or set MODEL_BASE_URL/MODEL_ID to another OpenAI-compatible endpoint.",
        },
      },
      { status: 503 },
    );
  }

  const freeLane = Boolean(process.env.MODEL_BASE_URL) && process.env.MODEL_TOOLS !== "1";
  const openai = createOpenAI({
    baseURL,
    apiKey: apiKey || "anonymous",
    // Anonymous free lanes measured 2026-12-18 reject requests carrying an
    // Authorization header or stream_options (400 "Invalid model or alias"),
    // both of which the AI SDK sends by default. Strip them on that lane.
    fetch: freeLane
      ? async (input, init) => {
          const headers = new Headers(init?.headers);
          if (!apiKey) headers.delete("authorization");
          let body = init?.body;
          if (typeof body === "string") {
            try {
              const parsed = JSON.parse(body);
              delete parsed.stream_options;
              body = JSON.stringify(parsed);
            } catch {
              // leave body untouched
            }
          }
          return fetch(input, { ...init, headers, body });
        }
      : undefined,
  });
  const modelMessages = await convertToModelMessages(messages);
  const question = modelMessages.at(-1);
  if (question?.role !== "user") {
    return badRequest("messages must end with a user message");
  }

  // Gateway mode: the model calls lookout tools itself. Free-lane mode
  // (MODEL_BASE_URL set): measured 2026-12-18, the anonymous lane rejects
  // any `tools` payload with 400, so the server runs the lookout operation
  // the question needs and hands the model the real result as context.
  const lastUser = [...modelMessages].reverse().find((m) => m.role === "user");
  const questionText =
    typeof lastUser?.content === "string"
      ? lastUser.content
      : (lastUser?.content ?? [])
          .map((part) => (part.type === "text" ? part.text : ""))
          .join(" ");
  const scan = scanForSession(sessionIdFromCookieHeader(req.headers.get("cookie")));
  const context = freeLane ? contextForQuestion(scan, questionText) : null;

  const result = streamText({
    model: openai.chat(modelId),
    system:
      generateSystemPrompt({ cloud: true, library, promptOptions }) +
      (context
        ? `\n\nTool result already fetched for this question (${context.operation}). Compose the screen from this data only; do not call tools.\n${JSON.stringify(context.data)}`
        : ""),
    messages: modelMessages,
    tools: freeLane ? undefined : makeTools(scan),
    stopWhen: stepCountIs(8),
    maxRetries: 0,
    abortSignal: req.signal,
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      onError: (error) => (error instanceof Error ? error.message : String(error)),
    }),
  });
}

function badRequest(message: string): Response {
  return Response.json({ error: { message } }, { status: 400 });
}
