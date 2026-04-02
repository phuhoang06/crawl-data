"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.saveRuleConfig = saveRuleConfig;
exports.loadLatestRuleConfig = loadLatestRuleConfig;
const fs_1 = require("fs");
const path_1 = __importDefault(require("path"));
const RULES_DIR = path_1.default.join(process.cwd(), "checkpoints", "rules");
async function ensureDirExists(dir) {
    await fs_1.promises.mkdir(dir, { recursive: true });
}
async function saveRuleConfig(config) {
    await ensureDirExists(RULES_DIR);
    const fileName = `${config.domain.replace(/[^a-zA-Z0-9.-]/g, "_")}-${config.version}.json`;
    const fullPath = path_1.default.join(RULES_DIR, fileName);
    await fs_1.promises.writeFile(fullPath, JSON.stringify(config, null, 2), "utf8");
    return fullPath;
}
async function loadLatestRuleConfig(domain) {
    try {
        const files = await fs_1.promises.readdir(RULES_DIR);
        const prefix = domain.replace(/[^a-zA-Z0-9.-]/g, "_");
        const domainFiles = files.filter((f) => f.startsWith(prefix) && f.endsWith(".json"));
        if (domainFiles.length === 0)
            return null;
        const stats = await Promise.all(domainFiles.map(async (f) => ({
            name: f,
            stat: await fs_1.promises.stat(path_1.default.join(RULES_DIR, f)),
        })));
        stats.sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs);
        const latestPath = path_1.default.join(RULES_DIR, stats[0].name);
        const raw = await fs_1.promises.readFile(latestPath, "utf8");
        return JSON.parse(raw);
    }
    catch {
        return null;
    }
}
