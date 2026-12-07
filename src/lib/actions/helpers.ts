import "server-only";

import type { FormState } from "@/lib/validation/common";

/**
 * FormData -> plain object for Zod.
 *
 * Two conventions worth knowing:
 *
 *  - A field named `foo[]` always becomes an array, even with one value selected.
 *    Without this, a single checked box would arrive as a scalar and fail an
 *    array schema.
 *
 *  - An empty string becomes `undefined`. This matters for optional numbers:
 *    `Number("")` is 0, so an untouched optional price field would otherwise be
 *    saved as zero rather than left unset.
 */
export function formObject(formData: FormData): Record<string, unknown> {
  const result: Record<string, unknown> = {};

  for (const key of new Set(formData.keys())) {
    if (key.endsWith("[]")) {
      result[key.slice(0, -2)] = formData.getAll(key);
      continue;
    }

    const value = formData.get(key);
    result[key] = typeof value === "string" && value.trim() === "" ? undefined : value;
  }

  return result;
}

// Postgres error codes the RPCs raise deliberately, mapped to the message the
// admin should see. Anything else is logged server-side and reported generically,
// so internal details never reach the client.
const EXPECTED_CODES = new Set([
  "22023", // invalid parameter — our own validation messages
  "23514", // check violation — capacity / stock guards
  "42501", // insufficient privilege
  "54000", // program limit exceeded — our rate limits
  "P0002", // no data found
]);

type PostgrestLikeError = { message: string; code?: string | null };

export function databaseErrorToFormState(
  error: PostgrestLikeError,
  context: string,
): FormState {
  if (error.code && EXPECTED_CODES.has(error.code)) {
    return { ok: false, message: error.message };
  }

  if (error.code === "23505") {
    return { ok: false, message: "That already exists — use a different name or code." };
  }

  if (error.code === "23503") {
    return { ok: false, message: "That refers to something which no longer exists." };
  }

  console.error(`[${context}]`, error);
  return { ok: false, message: "Something went wrong saving that. Please try again." };
}
