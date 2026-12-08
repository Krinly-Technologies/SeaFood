import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";
import AnalyticsGate from "@/components/analytics/AnalyticsGate";
import RegisterServiceWorker from "@/components/pwa/RegisterServiceWorker";
import { localBusinessJsonLd, organizationJsonLd, websiteJsonLd } from "@/lib/seo";
import { SITE } from "@/lib/site";

// Both optional and public by design (the tags they produce are visible in
// page source regardless) — see .env.example. Omitted entirely from
// `metadata.verification` whenever unset, rather than rendered empty.
const verification: NonNullable<Metadata["verification"]> = {
  ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION }
    : {}),
  ...(process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION
    ? { other: { "msvalidate.01": process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION } }
    : {}),
};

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
    default: `${SITE.name} | Fresh Fish & Seafood Delivery in Mambakkam, Chennai`,
    template: `%s | ${SITE.name}`,
  },
  description: SITE.description,
  keywords: [
    SITE.name,
    SITE.historicalName,
    "fish shop Mambakkam",
    "fresh fish near me",
    "seafood delivery Mambakkam",
    "fish shop near me",
    "fresh fish Chennai",
    "seafood Chennai",
    "prawns Chennai",
    "crab Chennai",
    "meen kadai",
    "Mahendran",
  ],
  openGraph: {
    title: `${SITE.name} | Fresh Fish & Seafood Delivery in Mambakkam, Chennai`,
    description: SITE.description,
    url: SITE.url,
    siteName: SITE.name,
    locale: "en_IN",
    type: "website",
    images: ["/assets/fish-animation/backgrounds/hero.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE.name} | Fresh Fish & Seafood Delivery in Mambakkam, Chennai`,
    description: SITE.description,
    images: ["/assets/fish-animation/backgrounds/hero.png"],
  },
  icons: {
    icon: "/assets/brand/logo.jpeg",
  },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    title: SITE.name,
    statusBarStyle: "black-translucent",
  },
  ...(Object.keys(verification).length > 0 ? { verification } : {}),
};

export const viewport: Viewport = {
  themeColor: "#0a1930",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${fraunces.variable} ${inter.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-ivory text-ink">
        <AnalyticsGate />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd()) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd()) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(localBusinessJsonLd()) }}
        />
        <RegisterServiceWorker />
        {children}
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
