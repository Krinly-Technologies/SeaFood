import { z } from "zod";

import { checkbox, optionalText, slug, sortOrder } from "./common";

// Admins pick a date and time in the browser's local time; the <input
// type="datetime-local"> value has no timezone, so it is interpreted as IST
// (the store's only timezone — see business_today()) and converted to UTC here,
// the same boundary-conversion principle as rupeeAmount/gramWeight in common.ts.
const scheduleAt = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, { error: "Enter a valid date and time" })
  .nullish()
  .transform((value) => (value ? new Date(`${value}:00+05:30`).toISOString() : undefined));

export const bannerInputSchema = z
  .object({
    id: z.uuid().optional(),
    title: optionalText(120),
    subtitle: optionalText(200),
    cta_label: optionalText(60),
    cta_href: optionalText(300),
    image_path_desktop: z.string().trim().min(1, { error: "Upload a desktop image" }).max(300),
    image_path_mobile: optionalText(300),
    sort_order: sortOrder,
    is_active: checkbox,
    start_at: scheduleAt,
    end_at: scheduleAt,
  })
  .refine(
    (v) => !v.start_at || !v.end_at || new Date(v.end_at) > new Date(v.start_at),
    { error: "End time must be after the start time", path: ["end_at"] },
  );

export const collectionInputSchema = z.object({
  id: z.uuid().optional(),
  slug,
  title_en: z.string().trim().min(2, { error: "Enter a title" }).max(80),
  title_ta: optionalText(80),
  subtitle: optionalText(200),
  sort_order: sortOrder,
  is_active: checkbox,
});

export const collectionProductInputSchema = z.object({
  collection_id: z.uuid(),
  product_id: z.uuid({ error: "Choose a product" }),
  sort_order: sortOrder,
});

export const categoryImageInputSchema = z.object({
  category_id: z.uuid(),
  image_path: z.string().trim().min(1, { error: "Upload an image" }).max(300),
});
