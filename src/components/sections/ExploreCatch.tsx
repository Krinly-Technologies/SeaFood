"use client";

import Image from "next/image";
import { motion } from "motion/react";
import { ArrowUpRight } from "lucide-react";

import { resolveStorefrontImage } from "@/lib/format";
import type { StorefrontCategory } from "@/lib/services/storefront";

const container = {
  hidden: {},
  show: {
    transition: { staggerChildren: 0.12, delayChildren: 0.05 },
  },
};

const item = {
  hidden: { opacity: 0, y: 36 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.7, ease: [0.22, 1, 0.36, 1] as const },
  },
};

export default function ExploreCatch({ categories }: { categories: StorefrontCategory[] }) {
  if (categories.length === 0) return null;

  return (
    <section
      id="catch"
      className="relative bg-ivory px-5 py-24 sm:px-8 sm:py-32"
    >
      <div className="mx-auto max-w-7xl">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.6 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          className="mb-12 flex flex-col gap-3 sm:mb-16"
        >
          <span className="text-xs font-medium uppercase tracking-[0.35em] text-gold">
            01 &mdash; Our Catch
          </span>
          <h2 className="max-w-xl font-display text-4xl font-medium leading-[1.05] text-ink sm:text-5xl md:text-6xl">
            Explore the fresh catch
          </h2>
          <p className="max-w-md text-sm text-ink-soft sm:text-base">
            Fresh from the Chennai coast — chosen, cleaned, and handed over by
            Annai Fish Stall.
          </p>
        </motion.div>

        <motion.div
          variants={container}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 0.2 }}
          className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4"
        >
          {categories.map((cat, i) => (
            <motion.a
              key={cat.id}
              href={`/shop?category=${cat.slug}`}
              variants={item}
              whileHover={{ y: -6 }}
              whileTap={{ scale: 0.97 }}
              className="group relative flex aspect-[3/4] flex-col justify-end overflow-hidden rounded-[1.75rem] bg-ink-soft/5 ring-1 ring-ink/5"
            >
              {cat.image_path && (
                <Image
                  src={resolveStorefrontImage(cat.image_path)}
                  alt={cat.name_en}
                  fill
                  sizes="(max-width: 640px) 46vw, (max-width: 1024px) 22vw, 320px"
                  className="object-cover transition-transform duration-700 ease-out group-hover:scale-110"
                  priority={i < 2}
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/5 to-transparent" />
              <div className="relative flex items-end justify-between gap-2 p-4 sm:p-5">
                <div>
                  <h3 className="font-display text-xl font-medium text-ivory sm:text-2xl">
                    {cat.name_en}
                  </h3>
                  {cat.description && (
                    <p className="mt-1 hidden text-xs text-ivory/75 sm:block">
                      {cat.description}
                    </p>
                  )}
                </div>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ivory/15 text-ivory ring-1 ring-ivory/30 transition-transform duration-500 group-hover:rotate-45">
                  <ArrowUpRight className="h-4 w-4" strokeWidth={2} />
                </span>
              </div>
            </motion.a>
          ))}
        </motion.div>
      </div>
    </section>
  );
}
