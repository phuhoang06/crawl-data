import { z } from "zod";

export const FieldErrorSchema = z.object({
  field: z.string().min(1),
  message: z.string().min(1),
});

export const UrlFailureSchema = z.object({
  url: z.string().min(1),
  errors: z.array(FieldErrorSchema).min(1),
});

export const RunReportSchema = z.object({
  domain: z.string().min(1),
  totalUrls: z.number().int().nonnegative(),
  passed: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  nullPrice: z.number().int().nonnegative(),
  failures: z.array(UrlFailureSchema),
  startedAt: z.string().min(1),
  finishedAt: z.string().min(1),
});

export type RunReport = z.infer<typeof RunReportSchema>;
export type UrlFailure = z.infer<typeof UrlFailureSchema>;

