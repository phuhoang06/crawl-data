import { promises as fs } from "fs";
import path from "path";
import type { RuleConfig } from "../domain/ruleConfig";

const RULES_DIR = path.join(process.cwd(), "checkpoints", "rules");

async function ensureDirExists(dir: string) {
  await fs.mkdir(dir, { recursive: true });
}

export async function saveRuleConfig(config: RuleConfig) {
  await ensureDirExists(RULES_DIR);
  const fileName = `${config.domain.replace(/[^a-zA-Z0-9.-]/g, "_")}-${config.version}.json`;
  const fullPath = path.join(RULES_DIR, fileName);
  await fs.writeFile(fullPath, JSON.stringify(config, null, 2), "utf8");
  return fullPath;
}

export async function loadLatestRuleConfig(domain: string): Promise<RuleConfig | null> {
  try {
    const files = await fs.readdir(RULES_DIR);
    const prefix = domain.replace(/[^a-zA-Z0-9.-]/g, "_");
    const domainFiles = files.filter((f) => f.startsWith(prefix) && f.endsWith(".json"));
    if (domainFiles.length === 0) return null;

    const stats = await Promise.all(
      domainFiles.map(async (f) => ({
        name: f,
        stat: await fs.stat(path.join(RULES_DIR, f)),
      })),
    );
    stats.sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs);
    const latestPath = path.join(RULES_DIR, stats[0].name);
    const raw = await fs.readFile(latestPath, "utf8");
    return JSON.parse(raw) as RuleConfig;
  } catch {
    return null;
  }
}

