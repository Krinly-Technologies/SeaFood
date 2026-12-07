"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { ShoppingBag } from "lucide-react";

import CollectionRail from "@/components/storefront/CollectionRail";
import type { ProductCardData } from "@/components/storefront/ProductCard";

export default function FeaturedCollection({
  title,
  subtitle,
  products,
}: {
  title: string;
  subtitle: string | null;
  products: ProductCardData[];
}) {
  if (products.length === 0) return null;

  return (
    <section className="relative bg-ivory px-5 py-20 sm:px-8 sm:py-28">
      <div className="mx-auto max-w-7xl">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.6 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          className="mb-10 flex flex-wrap items-end justify-between gap-4"
        >
          <div>
            <span className="text-xs font-medium uppercase tracking-[0.35em] text-gold">
              Bestsellers
            </span>
            <h2 className="mt-2 max-w-xl font-display text-3xl font-medium leading-[1.05] text-ink sm:text-4xl">
              {title}
            </h2>
            {subtitle && <p className="mt-2 max-w-md text-sm text-ink-soft">{subtitle}</p>}
          </div>
          <Link
            href="/shop"
            className="inline-flex items-center gap-2 rounded-full bg-gold px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-gold/85"
          >
            <ShoppingBag className="h-3.5 w-3.5" strokeWidth={2} />
            Order Online
          </Link>
        </motion.div>

        <CollectionRail products={products} />
      </div>
    </section>
  );
}
