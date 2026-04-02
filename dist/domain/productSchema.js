"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProductSchema = exports.VariantSchema = void 0;
const zod_1 = require("zod");
exports.VariantSchema = zod_1.z.object({
    sku: zod_1.z.string().min(1),
    price: zod_1.z.number().int().positive(),
    options: zod_1.z.record(zod_1.z.string(), zod_1.z.string()),
});
exports.ProductSchema = zod_1.z.object({
    url: zod_1.z.string().url(),
    title: zod_1.z.string().min(5),
    price: zod_1.z.number().int().positive(),
    images: zod_1.z.array(zod_1.z.string().url()).min(1),
    variants: zod_1.z.array(exports.VariantSchema).default([]),
});
