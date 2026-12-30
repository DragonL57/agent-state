import { existsSync, lstatSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getAgentDir, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import registerHooks, { controlStatus } from "./hooks.ts";
import registerCompactAt from "./compact/index.ts";
import { buildReviewBrief } from "./cone.ts";
import registerWebSearch from "./web-search.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const AGENT_DIR = getAgentDir();

/** Seed the owner-tunable summarizer config when absent. */
function ensureNativeSummarizerConfig(): boolean {
  const target = join(AGENT_DIR, "rig-compact-summarizer.json");
  try {
    if (lstatSync(target).isSymbolicLink()) return false;
    return false;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") return false;
  }
  try {
    writeFileSync(target, readFileSync(join(HERE, "config", "rig-compact-summarizer.json")), { flag: "wx", mode: 0o600 });
    return true;
  } catch {
    return false;
  }
}

export default function (pi: ExtensionAPI) {
  const seeded = ensureNativeSummarizerConfig();
  registerHooks(pi);
  registerCompactAt(pi);
  registerWebSearch(pi);
  pi.registerCommand("rig-status", {
    description: "Report the consolidated agent-rig extension state",
    handler: async (_args, ctx) => {
      const compactConfig = join(AGENT_DIR, "rig-compact.json");
      const nativeState = join(AGENT_DIR, "rig-compact-native.json");
      const lines = [
        `agent-rig: ${HERE}`,
        `compaction config: ${seeded ? "seeded" : "existing"} at ${join(AGENT_DIR, "rig-compact-summarizer.json")}`,
        `rig-compact config: ${existsSync(compactConfig) ? compactConfig : "default (30%)"}`,
        `native threshold state: ${existsSync(nativeState) ? nativeState : "none"}`,
        "commands: /rig-workflow, /rig-compact status, /rig-status, /rig-review-brief, /rig-task-code",
        "tools: web_search",
        `control: state=${controlStatus(pi).state} events=${controlStatus(pi).eventCount} log=${controlStatus(pi).logPath}`,
      ];
      ctx.ui.notify(lines.join("\n"), "info");
    },
  });
  pi.registerCommand("rig-review-brief", {
    description: "Build a bounded interface-cone brief for the current diff",
    handler: async (_args, ctx) => {
      ctx.ui.notify(buildReviewBrief(process.cwd()), "info");
    },
  });
}
