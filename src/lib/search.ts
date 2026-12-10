// The storefront search box's raw text is interpolated into a PostgREST
// `or=(...)` filter (see listStorefrontProducts), where `,` separates
// conditions, `()` group them, `"` / `\` quote, `:` introduces modifiers and
// `*` / `%` are ilike wildcards. A customer typing "prawn, crab" or
// "fish (big)" used to produce a malformed filter, PostgREST rejected it, and
// the whole /shop page crashed. Those characters carry no meaning in a product
// name search, so they become spaces; the length cap keeps a pasted paragraph
// out of the request URL.
//
// Kept outside lib/services (which is server-only) so it can be unit tested.
export function sanitizeSearchTerm(raw: string): string {
  return raw
    .replace(/[,()"\\*%:]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}
