"use client";

import { motion } from "motion/react";
import { Fish, Hand, MapPin, ShieldCheck } from "lucide-react";
import { SITE } from "@/lib/site";

const POINTS = [
  {
    icon: Fish,
    title: "Fresh, not frozen",
    body: "Catch sourced and sold the same day, straight from the Chennai coast.",
  },
  {
    icon: Hand,
    title: "Founder-led, hands-on",
    body: `${SITE.founder} personally selects and cleans the catch at the stall.`,
  },
  {
    icon: ShieldCheck,
    title: "Cleaned to your preference",
    body: "Every fish, prawn, and crab is prepared the way you want it, on request.",
  },
  {
    icon: MapPin,
    title: "Rooted in Chennai",
    body: "A local seafood stall, known to the neighbourhood it serves.",
  },
] as const;

export default function WhyAnnai() {
  return (
    <section id="why" className="relative bg-ink px-5 py-24 sm:px-8 sm:py-32">
      <div className="mx-auto max-w-6xl">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.6 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          className="mb-14 flex flex-col gap-3 sm:mb-20"
        >
          <span className="text-xs font-medium uppercase tracking-[0.35em] text-gold">
            05 &mdash; Why Annai
          </span>
          <h2 className="max-w-xl font-display text-4xl font-medium leading-[1.05] text-ivory sm:text-5xl md:text-6xl">
            Seafood you can trust
          </h2>
        </motion.div>

        <div className="grid grid-cols-1 gap-px overflow-hidden rounded-[1.75rem] bg-ivory/10 sm:grid-cols-2 lg:grid-cols-4">
          {POINTS.map((point, i) => (
            <motion.div
              key={point.title}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.5 }}
              transition={{ duration: 0.6, delay: i * 0.08, ease: "easeOut" }}
              className="flex flex-col gap-4 bg-ink p-7 sm:p-8"
            >
              <point.icon
                className="h-7 w-7 text-gold"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <h3 className="font-display text-lg font-medium text-ivory">
                {point.title}
              </h3>
              <p className="text-sm leading-relaxed text-ivory/70">
                {point.body}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
