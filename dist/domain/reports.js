"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RunReportSchema = exports.UrlFailureSchema = exports.FieldErrorSchema = void 0;
const zod_1 = require("zod");
exports.FieldErrorSchema = zod_1.z.object({
    field: zod_1.z.string().min(1),
    message: zod_1.z.string().min(1),
});
exports.UrlFailureSchema = zod_1.z.object({
    url: zod_1.z.string().min(1),
    errors: zod_1.z.array(exports.FieldErrorSchema).min(1),
});
exports.RunReportSchema = zod_1.z.object({
    domain: zod_1.z.string().min(1),
    totalUrls: zod_1.z.number().int().nonnegative(),
    passed: zod_1.z.number().int().nonnegative(),
    failed: zod_1.z.number().int().nonnegative(),
    nullPrice: zod_1.z.number().int().nonnegative(),
    failures: zod_1.z.array(exports.UrlFailureSchema),
    startedAt: zod_1.z.string().min(1),
    finishedAt: zod_1.z.string().min(1),
});
