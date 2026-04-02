"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CaseFileSchema = exports.CaseEntrySchema = exports.RuleCaseSchema = exports.PromptCaseSchema = void 0;
exports.loadCases = loadCases;
exports.upsertPromptCase = upsertPromptCase;
exports.upsertRuleCase = upsertRuleCase;
exports.findBestCase = findBestCase;
const fs_1 = require("fs");
const path_1 = __importDefault(require("path"));
const zod_1 = require("zod");
const CASES_DIR = path_1.default.join(process.cwd(), "checkpoints", "cases");
exports.PromptCaseSchema = zod_1.z.object({
    fingerprint: zod_1.z.string().min(1),
    kind: zod_1.z.literal("prompt"),
    promptTemplate: zod_1.z.string().min(1),
    createdAt: zod_1.z.string().min(1),
    updatedAt: zod_1.z.string().min(1),
});
exports.RuleCaseSchema = zod_1.z.object({
    fingerprint: zod_1.z.string().min(1),
    kind: zod_1.z.literal("rule"),
    ruleConfig: zod_1.z.any(),
    createdAt: zod_1.z.string().min(1),
    updatedAt: zod_1.z.string().min(1),
});
exports.CaseEntrySchema = zod_1.z.union([exports.PromptCaseSchema, exports.RuleCaseSchema]);
exports.CaseFileSchema = zod_1.z.object({
    domain: zod_1.z.string().min(1),
    version: zod_1.z.number().int().nonnegative(),
    entries: zod_1.z.array(exports.CaseEntrySchema),
});
async function ensureDirExists(dir) {
    await fs_1.promises.mkdir(dir, { recursive: true });
}
function caseFilePath(domain) {
    const safe = domain.replace(/[^a-zA-Z0-9.-]/g, "_");
    return path_1.default.join(CASES_DIR, `${safe}.json`);
}
async function loadCases(domain) {
    await ensureDirExists(CASES_DIR);
    const p = caseFilePath(domain);
    try {
        const raw = await fs_1.promises.readFile(p, "utf8");
        return exports.CaseFileSchema.parse(JSON.parse(raw));
    }
    catch {
        return { domain, version: 0, entries: [] };
    }
}
async function upsertPromptCase(domain, fingerprint, promptTemplate) {
    const now = new Date().toISOString();
    const file = await loadCases(domain);
    const existing = file.entries.find((e) => e.fingerprint === fingerprint && e.kind === "prompt");
    if (existing && existing.kind === "prompt") {
        existing.promptTemplate = promptTemplate;
        existing.updatedAt = now;
    }
    else {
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
    await fs_1.promises.writeFile(caseFilePath(domain), JSON.stringify(file, null, 2), "utf8");
}
async function upsertRuleCase(domain, fingerprint, ruleConfig) {
    const now = new Date().toISOString();
    const file = await loadCases(domain);
    const existing = file.entries.find((e) => e.fingerprint === fingerprint && e.kind === "rule");
    if (existing && existing.kind === "rule") {
        existing.ruleConfig = ruleConfig;
        existing.updatedAt = now;
    }
    else {
        file.entries.push({
            fingerprint,
            kind: "rule",
            ruleConfig,
            createdAt: now,
            updatedAt: now,
        });
    }
    file.version += 1;
    await ensureDirExists(CASES_DIR);
    await fs_1.promises.writeFile(caseFilePath(domain), JSON.stringify(file, null, 2), "utf8");
}
function findBestCase(file, fingerprint) {
    const rule = file.entries.find((e) => e.fingerprint === fingerprint && e.kind === "rule");
    const prompt = file.entries.find((e) => e.fingerprint === fingerprint && e.kind === "prompt");
    return { rule: rule?.kind === "rule" ? rule : undefined, prompt: prompt?.kind === "prompt" ? prompt : undefined };
}
