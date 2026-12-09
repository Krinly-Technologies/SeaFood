// Annai Fish World is the current brand; Annai Fish World is the name the
// business traded under for years before this storefront launched. Both
// names appear deliberately (see organizationJsonLd's `alternateName` in
// src/lib/seo.ts, and the founder-story copy) so a customer searching the
// old name still finds and recognizes the business — never as two
// inconsistent brands shown side by side with no explanation.
export const SITE = {
  name: "Annai Fish World",
  historicalName: "Annai Fish World",
  founder: "Mahendran",
  location: "Mambakkam, Chennai",
  address: {
    line: "No. RM +5F2, Mambakkam - Medavakkam Main Rd, Mambakkam",
    city: "Chennai",
    state: "Tamil Nadu",
    pincode: "600127",
    country: "IN",
  },
  // The real, contractual delivery limit — never advertise coverage beyond
  // this (see CLAUDE.md-adjacent SEO_SETUP.md's "no mass-produced locality
  // pages / no inaccurate Chennai-wide delivery claims" rule). The actual
  // serviceable area is whatever is configured in `delivery_zones` — this
  // number is the business's own stated outer limit, not a guarantee every
  // point within it is served.
  deliveryRadiusKm: 5,
  phoneDisplay: "+91 99400 53333",
  phoneHref: "tel:+919940053333",
  url: "https://annaifishworld.com",
  description:
    "Annai Fish World (formerly Annai Fish World) is a seafood retailer in Mambakkam, Chennai, founded by Mahendran, offering fresh fish, prawns, crab and daily catch with home delivery within 5 km of the store.",
} as const;

export const NAV_LINKS = [
  { label: "Home", href: "#home" },
  { label: "Our Catch", href: "#catch" },
  { label: "Founder", href: "#founder" },
  { label: "Gallery", href: "#gallery" },
  { label: "Journey", href: "#journey" },
  { label: "Why Annai", href: "#why" },
  { label: "Contact", href: "#contact" },
] as const;
