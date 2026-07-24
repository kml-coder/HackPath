import { spawn } from "node:child_process";
import { Signal } from "../types.js";
import { config } from "../config.js";

// YouTube via yt-dlp (no API key). OPT-IN: off unless ENABLE_YOUTUBE=1.
// Tutorials/walkthroughs are a weaker feasibility signal than SO/GitHub, so it's
// disabled by default; enable it in .env when you want video pointers too.
export async function youtubeSearch(keywords: string[]): Promise<Signal[]> {
  if (!config.enableYoutube) return [];
  const q = keywords.slice(0, 5).join(" ").trim();
  if (!q) return [];

  return new Promise<Signal[]>((resolve) => {
    const args = [
      `ytsearch4:${q}`,
      "--flat-playlist",
      "--print",
      "%(title)s ||| %(url)s",
      "--no-warnings",
      "--no-playlist",
    ];
    const child = spawn("yt-dlp", args, { stdio: ["ignore", "pipe", "ignore"] });

    let out = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), config.youtubeTimeoutMs);

    child.stdout.on("data", (d) => (out += d.toString()));
    child.on("error", () => {
      clearTimeout(timer);
      // yt-dlp not installed / not on PATH — degrade silently.
      resolve([]);
    });
    child.on("close", () => {
      clearTimeout(timer);
      const signals: Signal[] = out
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => {
          const [title, url] = line.split(" ||| ");
          return {
            source: "youtube" as const,
            title: title ?? "",
            url: url ?? "",
            snippet: "",
          };
        })
        .filter((s) => s.url.startsWith("http"));
      resolve(signals);
    });
  });
}
