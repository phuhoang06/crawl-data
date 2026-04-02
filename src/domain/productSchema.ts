import { z } from "zod";

export const VariantSchema = z.object({
  sku: z.string().min(1),
  price: z.number().int().positive(),
  options: z.record(z.string(), z.string()),
});

export type Variant = z.infer<typeof VariantSchema>;

export const ProductSchema = z.object({
  url: z.string().url(),
  title: z.string().min(5),
  price: z.number().int().positive(),
  images: z.array(z.string().url()).min(1),
  variants: z.array(VariantSchema).default([]),
});

export type Product = z.infer<typeof ProductSchema>;

