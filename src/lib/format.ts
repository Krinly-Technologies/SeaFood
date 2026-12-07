import { env } from "@/lib/env";

// Display and parsing helpers for the project's two integer units: paise for
// money and grams for weight. Nothing here ever introduces a float into stored
// data — conversions round at the boundary and return integers.

// The product-images bucket is public-read (see the RLS migration), so a plain
// CDN-style URL works from both server and client components without a signed
// URL round trip.
export function publicImageUrl(storagePath: string): string {
  return `${env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/product-images/${storagePath}`;
}

// The storefront-images bucket is public-read too, for the same CDN-URL reason.
// Used for banners and admin-uploaded category imagery.
export function storefrontImageUrl(storagePath: string): string {
  return `${env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/storefront-images/${storagePath}`;
}

// categories.image_path predates admin-uploaded imagery, and seed banners point
// at existing /public brand photography rather than requiring a real upload: a
// path starting with "/" or "http" is used as-is; anything else is treated as a
// storefront-images storage path, resolved the same way product images are.
export function resolveStorefrontImage(imagePath: string): string {
  return imagePath.startsWith("/") || imagePath.startsWith("http")
    ? imagePath
    : storefrontImageUrl(imagePath);
}

// Static /public photography for each cutting_options.code — not admin-
// configurable, same as the category fallback photography: these illustrate a
// fixed, finite set of preparation styles that only changes via a migration,
// never via the storefront CMS.
const CUTTING_OPTION_IMAGES: Record<string, string> = {
  whole_uncleaned: "/assets/cutting-options/whole.webp",
  whole_cleaned: "/assets/cutting-options/whole-cleaned.webp",
  curry_cut: "/assets/cutting-options/curry-cut.webp",
  steaks: "/assets/cutting-options/steak-cut.webp",
  fillet: "/assets/cutting-options/boneless-fillet.webp",
  deveined: "/assets/cutting-options/peeled-deveined.webp",
};

export function cuttingOptionImage(code: string | null | undefined): string | null {
  if (!code) return null;
  return CUTTING_OPTION_IMAGES[code] ?? null;
}

const INR = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

const INR_WHOLE = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export function formatPaise(paise: number): string {
  return INR.format(paise / 100);
}

// For dense tables, where two decimal places on every row is noise.
export function formatPaiseShort(paise: number): string {
  return paise % 100 === 0 ? INR_WHOLE.format(paise / 100) : INR.format(paise / 100);
}

export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

export function paiseToRupees(paise: number): number {
  return paise / 100;
}

export function formatGrams(grams: number): string {
  if (Math.abs(grams) >= 1000) {
    const kg = grams / 1000;
    // Drop the decimal for whole kilograms: "2 kg", not "2.0 kg".
    return `${Number.isInteger(kg) ? kg : kg.toFixed(2)} kg`;
  }
  return `${grams} g`;
}

export function kgToGrams(kg: number): number {
  return Math.round(kg * 1000);
}

// "07:00:00" -> "7:00 AM". Postgres `time` values arrive as HH:MM:SS strings.
export function formatTime(time: string): string {
  const [hourRaw, minute] = time.split(":");
  const hour = Number(hourRaw);
  const suffix = hour >= 12 ? "PM" : "AM";
  const display = hour % 12 === 0 ? 12 : hour % 12;
  return `${display}:${minute} ${suffix}`;
}

export function formatSlotWindow(start: string, end: string): string {
  return `${formatTime(start)} – ${formatTime(end)}`;
}

const IST_DATE = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  weekday: "short",
  day: "numeric",
  month: "short",
});

// Slot dates are plain `date` values with no timezone. Parsing them as UTC noon
// keeps them on the intended calendar day when formatted in IST.
export function formatBusinessDate(isoDate: string): string {
  return IST_DATE.format(new Date(`${isoDate}T12:00:00Z`));
}

const IST_DATETIME = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

export function formatTimestamp(iso: string): string {
  return IST_DATETIME.format(new Date(iso));
}

// Today's date in the store's timezone, as YYYY-MM-DD. Matches public.business_today().
export function businessToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

// Lives here, not in lib/services/delivery.ts: that module is `server-only`,
// and these two are needed from client form components too (e.g. the opening-
// hours row), so importing anything from it at all would pull a server-only
// guard into the client bundle.
export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export function formatDays(days: number[]): string {
  if (days.length === 7) return "Every day";
  return [...days]
    .sort((a, b) => a - b)
    .map((d) => DAY_NAMES[d])
    .join(", ");
}
