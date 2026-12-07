"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import useEmblaCarousel from "embla-carousel-react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { resolveStorefrontImage } from "@/lib/format";

export type BannerSlide = {
  id: string;
  title: string | null;
  subtitle: string | null;
  cta_label: string | null;
  cta_href: string | null;
  image_path_desktop: string;
  image_path_mobile: string | null;
};

export default function BannerCarousel({ banners }: { banners: BannerSlide[] }) {
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: banners.length > 1 });
  const [selected, setSelected] = useState(0);

  const onSelect = useCallback(() => {
    if (emblaApi) setSelected(emblaApi.selectedScrollSnap());
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    const syncSelected = () => onSelect();
    syncSelected();
    emblaApi.on("select", onSelect);
    return () => {
      emblaApi.off("select", onSelect);
    };
  }, [emblaApi, onSelect]);

  if (banners.length === 0) return null;

  return (
    <div className="relative overflow-hidden rounded-2xl">
      <div ref={emblaRef} className="overflow-hidden">
        <div className="flex">
          {banners.map((banner) => {
            const content = (
              <>
                <div className="relative aspect-[16/7] w-full sm:hidden">
                  <Image
                    src={resolveStorefrontImage(banner.image_path_mobile ?? banner.image_path_desktop)}
                    alt={banner.title ?? ""}
                    fill
                    sizes="100vw"
                    className="object-cover"
                    priority
                  />
                </div>
                <div className="relative hidden aspect-[16/6] w-full sm:block">
                  <Image
                    src={resolveStorefrontImage(banner.image_path_desktop)}
                    alt={banner.title ?? ""}
                    fill
                    sizes="100vw"
                    className="object-cover"
                    priority
                  />
                </div>
                {(banner.title || banner.subtitle) && (
                  <div className="absolute inset-0 flex flex-col items-start justify-center gap-2 bg-gradient-to-r from-ink/70 via-ink/20 to-transparent px-6 sm:px-10">
                    {banner.title && (
                      <h3 className="max-w-md font-display text-xl font-medium text-ivory sm:text-3xl">
                        {banner.title}
                      </h3>
                    )}
                    {banner.subtitle && (
                      <p className="max-w-sm text-xs text-ivory/85 sm:text-sm">{banner.subtitle}</p>
                    )}
                    {banner.cta_label && banner.cta_href && (
                      <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-gold px-4 py-2 text-xs font-medium text-ink sm:text-sm">
                        {banner.cta_label}
                      </span>
                    )}
                  </div>
                )}
              </>
            );

            return (
              <div key={banner.id} className="relative min-w-0 flex-[0_0_100%]">
                {banner.cta_href ? (
                  <Link href={banner.cta_href} className="block">
                    {content}
                  </Link>
                ) : (
                  content
                )}
              </div>
            );
          })}
        </div>
      </div>

      {banners.length > 1 && (
        <>
          <button
            type="button"
            onClick={() => emblaApi?.scrollPrev()}
            aria-label="Previous banner"
            className="absolute left-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-ivory/80 text-ink shadow hover:bg-ivory"
          >
            <ChevronLeft className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => emblaApi?.scrollNext()}
            aria-label="Next banner"
            className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-ivory/80 text-ink shadow hover:bg-ivory"
          >
            <ChevronRight className="size-4" />
          </button>
          <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
            {banners.map((banner, i) => (
              <button
                key={banner.id}
                type="button"
                onClick={() => emblaApi?.scrollTo(i)}
                aria-label={`Go to banner ${i + 1}`}
                className={`h-1.5 rounded-full transition-all ${
                  i === selected ? "w-6 bg-ivory" : "w-1.5 bg-ivory/50"
                }`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
