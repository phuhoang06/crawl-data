import { z } from "zod";

export const StrategyTypeSchema = z.enum([
  "css",
  "xpath",
  "json_ld",
  "json_path",
  "regex",
  "network_api",
]);
export type StrategyType = z.infer<typeof StrategyTypeSchema>;

export const TransformNameSchema = z.enum([
  "trim",
  "cleanCurrencyToInt",
  "toAbsoluteUrl",
  "unique",
]);
export type TransformName = z.infer<typeof TransformNameSchema>;

export const StrategySchema = z.object({
  type: StrategyTypeSchema,
  selector: z.string().min(1).optional(),
  path: z.string().min(1).optional(),
  pattern: z.string().min(1).optional(),
  transform: z.array(TransformNameSchema).default([]),
});
export type Strategy = z.infer<typeof StrategySchema>;

export const RuleFieldSchema = z.enum(["title", "price", "images", "variants"]);
export type RuleField = z.infer<typeof RuleFieldSchema>;

export const RuleConfigSchema = z.object({
  domain: z.string().min(1),
  version: z.string().min(1),
  strategies: z.record(RuleFieldSchema, z.array(StrategySchema).min(1)),
  selectorPolicy: z
    .object({
      forbidClassLike: z.array(z.string()).default(["tailwind", "utility", "hash"]),
      preferAttributes: z.array(z.string()).default(["data-", "itemprop"]),
    })
    .default(() => ({
      forbidClassLike: ["tailwind", "utility", "hash"],
      preferAttributes: ["data-", "itemprop"],
    })),
});

export type RuleConfig = z.infer<typeof RuleConfigSchema>;

