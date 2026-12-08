import { z } from "zod";

import { checkbox, gramWeight, optionalText, rupeeAmount, slug, sortOrder } from "./common";

export const categoryInputSchema = z.object({
  id: z.uuid().optional(),
  slug,
  name_en: z.string().trim().min(2, { error: "Enter a name" }).max(80),
  name_ta: optionalText(80),
  description: optionalText(500),
  image_path: optionalText(300),
  meta_title: optionalText(70),
  meta_description: optionalText(160),
  sort_order: sortOrder,
  is_active: checkbox,
});

export const productInputSchema = z
  .object({
    id: z.uuid().optional(),
    category_id: z.uuid({ error: "Choose a category" }),
    slug,
    name_en: z.string().trim().min(2, { error: "Enter a name" }).max(120),
    name_ta: optionalText(120),
    description_en: optionalText(1000),
    description_ta: optionalText(1000),
    meta_title: optionalText(70),
    meta_description: optionalText(160),
    gross_weight_g: z.coerce.number().int().positive().max(100_000).optional(),
    net_weight_min_g: z.coerce.number().int().positive().max(100_000).optional(),
    net_weight_max_g: z.coerce.number().int().positive().max(100_000).optional(),
    low_stock_threshold_g: z.coerce
      .number()
      .int({ error: "Whole grams only" })
      .min(0)
      .max(1_000_000)
      .default(2000),
    sort_order: sortOrder,
    is_active: checkbox,
    is_combo: checkbox,
  })
  // Either both ends of the yield estimate or neither, and min <= max. Mirrors the
  // products_net_weight_range CHECK so the user sees a field error, not a 500.
  .refine(
    (v) =>
      (v.net_weight_min_g === undefined && v.net_weight_max_g === undefined) ||
      (v.net_weight_min_g !== undefined && v.net_weight_max_g !== undefined),
    { error: "Enter both the minimum and maximum, or leave both blank", path: ["net_weight_min_g"] },
  )
  .refine(
    (v) =>
      v.net_weight_min_g === undefined ||
      v.net_weight_max_g === undefined ||
      v.net_weight_max_g >= v.net_weight_min_g,
    { error: "Maximum must be at least the minimum", path: ["net_weight_max_g"] },
  );

export const variantInputSchema = z
  .object({
    id: z.uuid().optional(),
    product_id: z.uuid(),
    label: z.string().trim().min(1, { error: "Enter a label, e.g. 500 g pack" }).max(60),
    pack_weight_g: gramWeight(100_000),
    price_paise: rupeeAmount(100_000),
    cleaning_charge_paise: rupeeAmount(10_000),
    estimated_net_weight_min_g: z.coerce.number().int().positive().max(100_000).optional(),
    estimated_net_weight_max_g: z.coerce.number().int().positive().max(100_000).optional(),
    sort_order: sortOrder,
    is_active: checkbox,
  })
  .refine((v) => v.price_paise > 0, { error: "Enter a price", path: ["price_paise"] })
  .refine(
    (v) =>
      (v.estimated_net_weight_min_g === undefined &&
        v.estimated_net_weight_max_g === undefined) ||
      (v.estimated_net_weight_min_g !== undefined &&
        v.estimated_net_weight_max_g !== undefined),
    {
      error: "Enter both the minimum and maximum, or leave both blank",
      path: ["estimated_net_weight_min_g"],
    },
  )
  .refine(
    (v) =>
      v.estimated_net_weight_max_g === undefined ||
      v.estimated_net_weight_max_g <= v.pack_weight_g,
    {
      error: "Cleaned weight cannot exceed the pack weight",
      path: ["estimated_net_weight_max_g"],
    },
  );

export const cuttingOptionInputSchema = z.object({
  id: z.uuid().optional(),
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9]+(_[a-z0-9]+)*$/, {
      error: "Lowercase letters, numbers and single underscores only",
    }),
  name_en: z.string().trim().min(2, { error: "Enter a name" }).max(80),
  name_ta: optionalText(80),
  description: optionalText(300),
  sort_order: sortOrder,
  is_active: checkbox,
});

// One cut on one product. Edited a row at a time so each change gets its own
// clear success or error, rather than one opaque bulk submit.
export const productCuttingOptionSchema = z.object({
  product_id: z.uuid(),
  cutting_option_id: z.uuid(),
  extra_charge_paise: rupeeAmount(10_000),
  yield_pct: z.coerce
    .number()
    .min(1, { error: "Must be between 1 and 100" })
    .max(100, { error: "Must be between 1 and 100" })
    .optional(),
  is_default: checkbox,
});

export const comboItemInputSchema = z.object({
  combo_product_id: z.uuid(),
  component_product_id: z.uuid({ error: "Choose a component" }),
  component_pack_weight_g: gramWeight(100_000),
  display_label: optionalText(80),
});

export const publishCatchSchema = z.object({
  product_ids: z.array(z.uuid()).min(1, { error: "Select at least one product" }),
  available: z.boolean(),
});
