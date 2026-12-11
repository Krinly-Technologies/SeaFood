import Image from "next/image";
import Link from "next/link";
import { ShoppingCart, Scissors } from "lucide-react";

import { Badge } from "@/components/ui/surfaces";
import { formatGrams, formatPaiseShort, publicImageUrl, resolveStorefrontImage } from "@/lib/format";

// A structural subset, not the full StorefrontProduct/RelatedProduct type: the
// "related products" rail fetches fewer columns than the main grid, and this
// is all either one actually renders. Weight range and cutting-option count
// are optional — not every caller's query selects them.
export type ProductCardData = {
  id: string;
  slug: string;
  name_en: string;
  name_ta: string | null;
  net_weight_min_g?: number | null;
  net_weight_max_g?: number | null;
  categories?: { image_path: string | null } | null;
  product_variants: {
    price_paise: number;
    is_active: boolean;
    is_sellable: boolean;
  }[];
  product_images: { storage_path: string; alt_text: string | null; is_primary: boolean }[];
  product_cutting_options?: { cutting_option_id: string }[];
};

export default function ProductCard({
  product,
  theme = "light",
  priority = false,
}: {
  product: ProductCardData;
  /** "navy" and "storefront" are opt-in, used only by the /shop grid — see
   * CLAUDE.md on preserving the marketing site. */
  theme?: "light" | "navy" | "storefront";
  /** Set for the first few above-the-fold cards in a grid, to help LCP. */
  priority?: boolean;
}) {
  const activeVariants = product.product_variants.filter((v) => v.is_active);
  const cheapest = activeVariants.reduce<typeof activeVariants[number] | null>(
    (min, v) => (min === null || v.price_paise < min.price_paise ? v : min),
    null,
  );
  const inStock = activeVariants.some((v) => v.is_sellable);
  const primaryImage =
    product.product_images.find((img) => img.is_primary) ?? product.product_images[0];
  // No per-product photo yet (product_images is empty until an admin uploads
  // one in /admin/catalogue) falls back to the category's own photo rather
  // than a blank placeholder box — a real, brand-shot image beats grey text.
  const categoryImagePath = product.categories?.image_path;
  const cutCount = product.product_cutting_options?.length ?? 0;
  const navy = theme === "navy";
  const storefront = theme === "storefront";

  if (storefront) {
    return (
      <Link
        href={`/shop/${product.slug}`}
        className="group flex flex-col overflow-hidden rounded-2xl border border-ink/10 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
      >
        <div className="relative aspect-square w-full overflow-hidden bg-ink/5">
          {primaryImage ? (
            <Image
              src={publicImageUrl(primaryImage.storage_path)}
              alt={primaryImage.alt_text ?? product.name_en}
              fill
              sizes="(min-width: 768px) 25vw, 50vw"
              className="object-cover transition duration-300 group-hover:scale-105"
              priority={priority}
            />
          ) : categoryImagePath ? (
            <Image
              src={resolveStorefrontImage(categoryImagePath)}
              alt={product.name_en}
              fill
              sizes="(min-width: 768px) 25vw, 50vw"
              className="object-cover opacity-90 transition duration-300 group-hover:scale-105 group-hover:opacity-100"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-ink/30">
              {product.name_en}
            </div>
          )}
          {cutCount > 0 && (
            <div className="absolute left-2 top-2">
              <Badge tone="accent" className="bg-blue-50 text-blue-700">
                <Scissors className="size-3" />
                {cutCount} cut{cutCount > 1 ? "s" : ""}
              </Badge>
            </div>
          )}
          {!inStock && (
            <div className="absolute inset-x-0 bottom-0 bg-ink/80 py-1 text-center text-xs font-medium text-ivory">
              Sold out today
            </div>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-1 p-3.5">
          <p className="font-display text-base text-ink">{product.name_en}</p>
          {product.net_weight_min_g && product.net_weight_max_g && (
            <p className="text-xs text-ink/50">
              {formatGrams(product.net_weight_min_g)}–{formatGrams(product.net_weight_max_g)} net
            </p>
          )}
          <div className="mt-auto flex items-center justify-between gap-2 pt-2">
            {cheapest ? (
              <span className="text-sm font-semibold text-ink">
                From {formatPaiseShort(cheapest.price_paise)}
              </span>
            ) : (
              <span className="text-sm text-ink/50">Unavailable</span>
            )}
            <span className="flex h-8 items-center gap-1.5 rounded-full bg-blue-600 px-3 text-xs font-semibold text-white transition group-hover:bg-blue-700">
              <ShoppingCart className="size-3.5" />
              Add
            </span>
          </div>
        </div>
      </Link>
    );
  }

  return (
    // No backdrop-blur on the navy card: a full grid of cards each blurring
    // the page behind them is re-rendered on every scroll frame, and over the
    // heavily darkened ocean backdrop the blur was all but invisible anyway.
    <Link
      href={`/shop/${product.slug}`}
      className={
        navy
          ? "group flex flex-col overflow-hidden rounded-2xl border border-navy-line bg-white/[0.05] transition hover:border-gold/50 hover:bg-white/[0.07] hover:shadow-[0_0_28px_-6px_rgba(182,138,59,0.45)]"
          : "group flex flex-col overflow-hidden rounded-2xl border border-ink/10 bg-surface transition hover:border-ink/25 hover:shadow-md"
      }
    >
      <div className={`relative aspect-square w-full overflow-hidden ${navy ? "bg-white/5" : "bg-ink/5"}`}>
        {primaryImage ? (
          <Image
            src={publicImageUrl(primaryImage.storage_path)}
            alt={primaryImage.alt_text ?? product.name_en}
            fill
            sizes="(min-width: 768px) 25vw, 50vw"
            className="object-cover transition duration-300 group-hover:scale-105"
            priority={priority}
          />
        ) : categoryImagePath ? (
          <>
            <Image
              src={resolveStorefrontImage(categoryImagePath)}
              alt={product.name_en}
              fill
              sizes="(min-width: 768px) 25vw, 50vw"
              className="object-cover opacity-90 transition duration-300 group-hover:scale-105 group-hover:opacity-100"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-ink/60 via-ink/0 to-transparent" />
          </>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-ink/30">
            {product.name_en}
          </div>
        )}
        <div className="absolute left-2 top-2 flex flex-wrap gap-1">
          {inStock && <Badge tone="success">Fresh today</Badge>}
          {cutCount > 0 && (
            <Badge tone="accent">
              <Scissors className="size-3" />
              {cutCount} cut{cutCount > 1 ? "s" : ""}
            </Badge>
          )}
        </div>
        {!inStock && (
          <div className="absolute inset-x-0 bottom-0 bg-ink/80 py-1 text-center text-xs font-medium text-ivory">
            Sold out today
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3.5">
        <p className={`font-display text-base ${navy ? "text-navy-ivory" : "text-ink"}`}>
          {product.name_en}
        </p>
        {product.name_ta && (
          <p className={`text-xs ${navy ? "text-navy-muted" : "text-ink/50"}`}>{product.name_ta}</p>
        )}
        {product.net_weight_min_g && product.net_weight_max_g && (
          <p className={`text-xs ${navy ? "text-navy-muted" : "text-ink/50"}`}>
            {formatGrams(product.net_weight_min_g)}–{formatGrams(product.net_weight_max_g)} net
          </p>
        )}
        <div className="mt-auto flex items-center justify-between pt-2">
          {cheapest ? (
            <span className={`text-sm font-semibold ${navy ? "text-gold" : "text-ink"}`}>
              From {formatPaiseShort(cheapest.price_paise)}
            </span>
          ) : (
            <span className={`text-sm ${navy ? "text-navy-muted" : "text-ink/50"}`}>Unavailable</span>
          )}
        </div>
      </div>
    </Link>
  );
}
