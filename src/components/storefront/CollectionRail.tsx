import ProductCard, { type ProductCardData } from "@/components/storefront/ProductCard";

export default function CollectionRail({
  title,
  subtitle,
  products,
  theme = "light",
}: {
  title?: string;
  subtitle?: string | null;
  products: ProductCardData[];
  /** "navy" and "storefront" are opt-in, used only by the /shop grid — see
   * CLAUDE.md on preserving the marketing site. */
  theme?: "light" | "navy" | "storefront";
}) {
  if (products.length === 0) return null;
  const navy = theme === "navy";

  return (
    <section className="py-2">
      {title && (
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h2 className={`font-display text-xl sm:text-2xl ${navy ? "text-navy-ivory" : "text-ink"}`}>
              {title}
            </h2>
            {subtitle && (
              <p className={`mt-0.5 text-sm ${navy ? "text-navy-muted" : "text-ink/60"}`}>{subtitle}</p>
            )}
          </div>
        </div>
      )}

      <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-1 snap-x snap-mandatory sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4">
        {products.map((product) => (
          <div key={product.id} className="w-40 shrink-0 snap-start sm:w-auto">
            <ProductCard product={product} theme={theme} />
          </div>
        ))}
      </div>
    </section>
  );
}
