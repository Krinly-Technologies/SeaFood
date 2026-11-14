export const SITE = {
  name: "Annai Fish Stall",
  founder: "Mahendran",
  location: "Chennai, Tamil Nadu",
  phoneDisplay: "+91 99400 53333",
  phoneHref: "tel:+919940053333",
  url: "https://annaifishstall.com",
  description:
    "Annai Fish Stall is an authentic seafood stall in Chennai founded by Mahendran, offering fresh fish, prawns, crab, and daily catch from the Tamil Nadu coast.",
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

export type Category = {
  id: string;
  name: string;
  tagline: string;
  image: string;
};

export const CATEGORIES: Category[] = [
  {
    id: "fish",
    name: "Fish",
    tagline: "Seer, pomfret & the day's whole catch",
    image: "/assets/categories/fish.jpg",
  },
  {
    id: "prawns",
    name: "Prawns",
    tagline: "Hand-picked, firm-bodied prawns",
    image: "/assets/categories/prawns.jpg",
  },
  {
    id: "crab",
    name: "Crab",
    tagline: "Live-sourced mud crab, cleaned to order",
    image: "/assets/categories/crab.jpg",
  },
  {
    id: "other",
    name: "Squid & More",
    tagline: "Squid and the rest of the coastal catch",
    image: "/assets/categories/other.jpg",
  },
];
