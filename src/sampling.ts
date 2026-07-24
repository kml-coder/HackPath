import type { Server } from "@modelcontextprotocol/sdk/server/index.js";

/**
 * Request a completion from the HOST model via MCP sampling.
 * Returns the text, or null if the host doesn't support sampling / times out / errors.
 * No API key needed — the host (e.g. Claude Code) runs the model.
 */
export async function sampleText(
  server: Server,
  prompt: string,
  maxTokens = 300,
  timeoutMs = 20_000
): Promise<string | null> {
  try {
    const timeout = new Promise<never>((_, rej) =>
      setTimeout(() => rej(new Error("sampling timeout")), timeoutMs)
    );
    const resp = await Promise.race([
      server.createMessage({
        messages: [{ role: "user", content: { type: "text", text: prompt } }],
        maxTokens,
        modelPreferences: { intelligencePriority: 0.4, speedPriority: 0.8 },
      }),
      timeout,
    ]);
    return resp.content?.type === "text" ? resp.content.text : null;
  } catch (e: any) {
    console.error("[feasibility] sampling unavailable:", e?.message ?? e);
    return null;
  }
}

/** Extract the first {...} JSON object from a model reply. */
export function parseJsonObject(text: string): any | null {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch {
    return null;
  }
}
