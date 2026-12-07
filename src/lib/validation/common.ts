import { z } from "zod";

// Admins type rupees; the database stores integer paise. Converting here means
// no form or action has to remember to multiply.
export const rupeeAmount = (max = 500_000) =>
  z.coerce
    .number({ error: "Enter an amount in rupees" })
    .min(0, { error: "Cannot be negative" })
    .max(max, { error: `Cannot exceed ₹${max.toLocaleString("en-IN")}` })
    .transform((value) => Math.round(value * 100));

// Likewise for weight: kilograms in the UI, integer grams in the database.
export const kilogramWeight = (max = 500) =>
  z.coerce
    .number({ error: "Enter a weight in kilograms" })
    .positive({ error: "Must be greater than zero" })
    .max(max, { error: `Cannot exceed ${max} kg` })
    .transform((value) => Math.round(value * 1000));

export const gramWeight = (max = 500_000) =>
  z.coerce
    .number({ error: "Enter a weight in grams" })
    .int({ error: "Must be a whole number of grams" })
    .positive({ error: "Must be greater than zero" })
    .max(max, { error: `Cannot exceed ${max} g` });

export const slug = z
  .string()
  .trim()
  .min(2, { error: "Too short" })
  .max(64, { error: "Too long" })
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, {
    error: "Lowercase letters, numbers and single hyphens only",
  });

export const indianPhone = z
  .string()
  .trim()
  .regex(/^\+?[0-9]{10,15}$/, { error: "Enter a valid phone number" });

export const indianPincode = z
  .string()
  .trim()
  .regex(/^[1-9][0-9]{5}$/, { error: "Enter a valid 6-digit pincode" });

export const latitude = z.coerce
  .number({ error: "Enter a latitude" })
  .min(-90, { error: "Latitude out of range" })
  .max(90, { error: "Latitude out of range" });

export const longitude = z.coerce
  .number({ error: "Enter a longitude" })
  .min(-180, { error: "Longitude out of range" })
  .max(180, { error: "Longitude out of range" });

export const sortOrder = z.coerce
  .number()
  .int({ error: "Must be a whole number" })
  .min(0)
  .max(9999)
  .default(0);

// Treat an empty form field as absent rather than as an empty string.
// `.nullish()`, not `.optional()`: FormData.get() returns `null` — not
// `undefined` — for a field that was never rendered (e.g. a hidden `next`
// input only added when there's a redirect target). A caller that reads
// formData.get() directly, skipping the formObject() helper's null-to-
// -undefined normalisation, would otherwise fail validation on a perfectly
// valid, simply-absent field.
export const optionalText = (max = 2000) =>
  z
    .string()
    .trim()
    .max(max, { error: `Cannot exceed ${max} characters` })
    .nullish()
    .transform((value) => (value && value.length > 0 ? value : undefined));

// HTML checkboxes submit "on" or nothing.
export const checkbox = z
  .union([z.boolean(), z.literal("on"), z.literal("true"), z.literal("false")])
  .optional()
  .transform((value) => value === true || value === "on" || value === "true");

export type FormState =
  | {
      ok: boolean;
      message?: string;
      fieldErrors?: Record<string, string[]>;
    }
  | undefined;

// Shapes a Zod failure into the FormState that useActionState renders.
export function toFormState(error: z.ZodError): FormState {
  const fieldErrors: Record<string, string[]> = {};

  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    fieldErrors[key] ??= [];
    fieldErrors[key].push(issue.message);
  }

  return { ok: false, message: "Please correct the highlighted fields.", fieldErrors };
}
