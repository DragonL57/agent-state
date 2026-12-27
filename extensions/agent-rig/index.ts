import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getAgentDir, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import registerHooks from "./hooks.ts";
import registerCompactAt from "./compact/index.ts";
import { buildReviewBrief } from "./cone.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const AGENT_DIR = getAgentDir();

/** Seed the third-party compaction package config from this tracked pack when absent. */
function ensureCompactionConfig(): boolean {
  const target = join(AGENT_DIR, "extensions", "pi-better-compaction", "config.json");
  try {
    if (lstatSync(target).isSymbolicLink()) return false;
    return false;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") return false;
  }
  try {
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, readFileSync(join(HERE, "config", "pi-better-compaction.json")), { flag: "wx", mode: 0o600 });
    return true;
  } catch {
    return false;
  }
}

export default function (pi: ExtensionAPI) {
  const seeded = ensureCompactionConfig();
  registerHooks(pi);
  registerCompactAt(pi);
  pi.registerCommand("rig-status", {
    description: "Report the consolidated agent-rig extension state",
    handler: async (_args, ctx) => {
      const compactConfig = join(AGENT_DIR, "pi-compact-at.json");
      const nativeState = join(AGENT_DIR, "pi-compact-at-native.json");
      const lines = [
        `agent-rig: ${HERE}`,
        `compaction config: ${seeded ? "seeded" : "existing"} at ${join(AGENT_DIR, "extensions", "pi-better-compaction", "config.json")}`,
        `compact-at config: ${existsSync(compactConfig) ? compactConfig : "default (30%)"}`,
        `native threshold state: ${existsSync(nativeState) ? nativeState : "none"}`,
        "commands: /lean-harness-status, /compact-at status, /rig-status, /rig-review-brief",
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
