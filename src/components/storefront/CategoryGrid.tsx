import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { resolveStorefrontImage } from "@/lib/format";
import type { StorefrontCategory } from "@/lib/services/storefront";

// Background tints cycle by index — purely decorative, so an admin adding a
// fifth or sixth category never breaks anything, it just repeats the palette.
const TINTS = [
  "bg-sky-50",
  "bg-orange-50",
  "bg-emerald-50",
  "bg-violet-50",
] as const;

export default function CategoryGrid({ categories }: { categories: StorefrontCategory[] }) {
  if (categories.length === 0) return null;

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4">
      {categories.map((category, index) => (
        <Link
          key={category.id}
          href={`/shop/category/${category.slug}`}
          className={`group relative flex min-h-[132px] flex-col justify-between overflow-hidden rounded-2xl p-4 transition hover:shadow-md sm:min-h-[160px] sm:p-5 ${TINTS[index % TINTS.length]}`}
        >
          {category.image_path && (
            <div className="absolute inset-y-0 right-0 w-[42%] opacity-90 transition group-hover:opacity-100 sm:w-2/5">
              <Image
                src={resolveStorefrontImage(category.image_path)}
                alt=""
                fill
                sizes="(min-width: 640px) 160px, 40vw"
                className="object-cover"
              />
            </div>
          )}
          <div className="relative max-w-[62%]">
            <h3 className="font-display text-lg font-semibold text-ink sm:text-xl">
              {category.name_en}
            </h3>
            {category.description && (
              <p className="mt-1 text-xs text-ink/60 sm:text-sm">{category.description}</p>
            )}
          </div>
          <span className="relative flex size-8 items-center justify-center rounded-full bg-white text-ink shadow-sm transition group-hover:bg-blue-600 group-hover:text-white">
            <ArrowRight className="size-4" />
          </span>
        </Link>
      ))}
    </div>
  );
}
