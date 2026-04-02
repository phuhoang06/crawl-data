"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RuleConfigSchema = exports.RuleFieldSchema = exports.StrategySchema = exports.TransformNameSchema = exports.StrategyTypeSchema = void 0;
const zod_1 = require("zod");
exports.StrategyTypeSchema = zod_1.z.enum([
    "css",
    "xpath",
    "json_ld",
    "json_path",
    "regex",
    "network_api",
]);
exports.TransformNameSchema = zod_1.z.enum([
    "trim",
    "cleanCurrencyToInt",
    "toAbsoluteUrl",
    "unique",
]);
exports.StrategySchema = zod_1.z.object({
    type: exports.StrategyTypeSchema,
    selector: zod_1.z.string().min(1).optional(),
    path: zod_1.z.string().min(1).optional(),
    pattern: zod_1.z.string().min(1).optional(),
    transform: zod_1.z.array(exports.TransformNameSchema).default([]),
});
exports.RuleFieldSchema = zod_1.z.enum(["title", "price", "images", "variants"]);
exports.RuleConfigSchema = zod_1.z.object({
    domain: zod_1.z.string().min(1),
    version: zod_1.z.string().min(1),
    strategies: zod_1.z.record(exports.RuleFieldSchema, zod_1.z.array(exports.StrategySchema).min(1)),
    selectorPolicy: zod_1.z
        .object({
        forbidClassLike: zod_1.z.array(zod_1.z.string()).default(["tailwind", "utility", "hash"]),
        preferAttributes: zod_1.z.array(zod_1.z.string()).default(["data-", "itemprop"]),
    })
        .default(() => ({
        forbidClassLike: ["tailwind", "utility", "hash"],
        preferAttributes: ["data-", "itemprop"],
    })),
});
