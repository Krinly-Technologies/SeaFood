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
