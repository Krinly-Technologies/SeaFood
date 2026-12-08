import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";
import RegisterServiceWorker from "@/components/pwa/RegisterServiceWorker";
import { SITE } from "@/lib/site";

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  style: ["normal", "italic"],
  weight: ["300", "400", "500", "600"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: `${SITE.name} | Fresh Seafood in Chennai`,
    template: `%s | ${SITE.name}`,
  },
  description: SITE.description,
  keywords: [
    "Annai Fish Stall",
    "fresh fish Chennai",
    "seafood Chennai",
    "fish stall Chennai",
    "prawns Chennai",
    "crab Chennai",
    "Mahendran",
  ],
  openGraph: {
    title: `${SITE.name} | Fresh Seafood in Chennai`,
    description: SITE.description,
    url: SITE.url,
    siteName: SITE.name,
    locale: "en_IN",
    type: "website",
    images: ["/assets/fish-animation/backgrounds/hero.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE.name} | Fresh Seafood in Chennai`,
    description: SITE.description,
    images: ["/assets/fish-animation/backgrounds/hero.png"],
  },
  icons: {
    icon: "/assets/brand/logo.jpeg",
  },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    title: "Annai Fish World",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#0a1930",
  width: "device-width",
  initialScale: 1,
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SeafoodRestaurant",
  "@id": `${SITE.url}/#business`,
  name: SITE.name,
  founder: {
    "@type": "Person",
    name: SITE.founder,
  },
  telephone: SITE.phoneHref.replace("tel:", ""),
  address: {
    "@type": "PostalAddress",
    addressLocality: "Chennai",
    addressRegion: "Tamil Nadu",
    addressCountry: "IN",
  },
  image: `${SITE.url}/assets/fish-animation/backgrounds/hero.png`,
  url: SITE.url,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${fraunces.variable} ${inter.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-ivory text-ink">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <RegisterServiceWorker />
        {children}
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
