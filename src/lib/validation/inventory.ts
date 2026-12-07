import { z } from "zod";

import { kilogramWeight, optionalText, rupeeAmount } from "./common";

// Fish is weighed in kilograms, so the admin forms take kg with decimals and the
// schema converts to the integer grams the database stores.

export const receiveStockSchema = z.object({
  product_id: z.uuid({ error: "Choose a product" }),
  received_qty_g: kilogramWeight(500),
  // Cost per kg. Optional: the shop does not always know it at intake time.
  procurement_cost_paise_per_kg: rupeeAmount(100_000).optional(),
  source_name: optionalText(120),
  source_contact: optionalText(60),
  business_date: z.coerce.date().optional(),
  notes: optionalText(300),
});

export const offlineSaleSchema = z.object({
  product_id: z.uuid({ error: "Choose a product" }),
  qty_g: kilogramWeight(500),
  note: optionalText(200),
});

export const wastageSchema = z.object({
  product_id: z.uuid({ error: "Choose a product" }),
  qty_g: kilogramWeight(500),
  // Required by the database too: a write-off without a reason is unauditable.
  reason: z.string().trim().min(3, { error: "Say why this stock was written off" }).max(200),
});

export const adjustStockSchema = z.object({
  product_id: z.uuid({ error: "Choose a product" }),
  // Signed, in kg: positive corrects upward, negative downward.
  delta_g: z.coerce
    .number({ error: "Enter a correction in kg" })
    .refine((v) => v !== 0, { error: "Enter a non-zero correction" })
    .refine((v) => Math.abs(v) <= 500, { error: "Cannot exceed 500 kg" })
    .transform((v) => Math.round(v * 1000)),
  reason: z.string().trim().min(3, { error: "Say why stock is being corrected" }).max(200),
});

export const togglePublishSchema = z.object({
  product_id: z.uuid(),
  available: z.coerce.boolean(),
});
