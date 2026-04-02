import { promises as fs } from "fs";
import path from "path";
import { z } from "zod";
import type { RuleConfig } from "../domain/ruleConfig";

const CASES_DIR = path.join(process.cwd(), "checkpoints", "cases");

export const PromptCaseSchema = z.object({
  fingerprint: z.string().min(1),
  kind: z.literal("prompt"),
  promptTemplate: z.string().min(1),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const RuleCaseSchema = z.object({
  fingerprint: z.string().min(1),
  kind: z.literal("rule"),
  ruleConfig: z.any(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const CaseEntrySchema = z.union([PromptCaseSchema, RuleCaseSchema]);
export type CaseEntry = z.infer<typeof CaseEntrySchema>;

export const CaseFileSchema = z.object({
  domain: z.string().min(1),
  version: z.number().int().nonnegative(),
  entries: z.array(CaseEntrySchema),
});

export type CaseFile = z.infer<typeof CaseFileSchema>;

async function ensureDirExists(dir: string) {
  await fs.mkdir(dir, { recursive: true });
}

function caseFilePath(domain: string) {
  const safe = domain.replace(/[^a-zA-Z0-9.-]/g, "_");
  return path.join(CASES_DIR, `${safe}.json`);
}

export async function loadCases(domain: string): Promise<CaseFile> {
  await ensureDirExists(CASES_DIR);
  const p = caseFilePath(domain);
  try {
    const raw = await fs.readFile(p, "utf8");
    return CaseFileSchema.parse(JSON.parse(raw));
  } catch {
    return { domain, version: 0, entries: [] };
  }
}

export async function upsertPromptCase(domain: string, fingerprint: string, promptTemplate: string) {
  const now = new Date().toISOString();
  const file = await loadCases(domain);
  const existing = file.entries.find((e) => e.fingerprint === fingerprint && e.kind === "prompt");
  if (existing && existing.kind === "prompt") {
    existing.promptTemplate = promptTemplate;
    existing.updatedAt = now;
  } else {
    file.entries.push({
      fingerprint,
      kind: "prompt",
      promptTemplate,
      createdAt: now,
      updatedAt: now,
    });
  }
  file.version += 1;
  await ensureDirExists(CASES_DIR);
  await fs.writeFile(caseFilePath(domain), JSON.stringify(file, null, 2), "utf8");
}

export async function upsertRuleCase(domain: string, fingerprint: string, ruleConfig: RuleConfig) {
  const now = new Date().toISOString();
  const file = await loadCases(domain);
  const existing = file.entries.find((e) => e.fingerprint === fingerprint && e.kind === "rule");
  if (existing && existing.kind === "rule") {
    (existing as any).ruleConfig = ruleConfig;
    existing.updatedAt = now;
  } else {
    file.entries.push({
      fingerprint,
      kind: "rule",
      ruleConfig,
      createdAt: now,
      updatedAt: now,
    } as any);
  }
  file.version += 1;
  await ensureDirExists(CASES_DIR);
  await fs.writeFile(caseFilePath(domain), JSON.stringify(file, null, 2), "utf8");
}

export function findBestCase(file: CaseFile, fingerprint: string) {
  const rule = file.entries.find((e) => e.fingerprint === fingerprint && e.kind === "rule");
  const prompt = file.entries.find((e) => e.fingerprint === fingerprint && e.kind === "prompt");
  return { rule: rule?.kind === "rule" ? rule : undefined, prompt: prompt?.kind === "prompt" ? prompt : undefined };
}

