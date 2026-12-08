import type { Metadata } from "next";
import Link from "next/link";
import { MapPin, Phone } from "lucide-react";

import Footer from "@/components/Footer";
import Breadcrumbs from "@/components/storefront/Breadcrumbs";
import MobileBottomNav from "@/components/storefront/MobileBottomNav";
import ShopNav from "@/components/storefront/ShopNav";
import WhatsAppButton from "@/components/storefront/WhatsAppButton";
import { Badge, Card, CardBody, CardHeader, CardTitle } from "@/components/ui/surfaces";
import { Button } from "@/components/ui/button";
import { DAY_NAMES, formatPaiseShort, formatTime } from "@/lib/format";
import { breadcrumbJsonLd, canonicalUrl, localBusinessJsonLd } from "@/lib/seo";
import { getStoreLocation, getStoreProfile, listStoreHours, listZones } from "@/lib/services/delivery";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Delivery Areas Near Mambakkam",
  description:
    `Fresh fish, prawns and crab delivered within ${SITE.deliveryRadiusKm} km of our Mambakkam store — ` +
    "cleaned and cut to order, on a delivery slot you choose, pay cash on delivery.",
  alternates: { canonical: canonicalUrl("/delivery-areas") },
};

export default async function DeliveryAreasPage() {
  const [storeProfile, hours, zones, location] = await Promise.all([
    getStoreProfile(),
    listStoreHours(),
    listZones(),
    getStoreLocation(),
  ]);

  const activeZones = zones.filter((zone) => zone.is_active);
  const directionsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${storeProfile?.name ?? SITE.name}, ${storeProfile?.address_line ?? SITE.address.line}, ${storeProfile?.city ?? SITE.address.city} ${storeProfile?.pincode ?? SITE.address.pincode}`,
  )}`;

  const breadcrumbItems = [
    { name: "Home", url: canonicalUrl("/") },
    { name: "Delivery Areas", url: canonicalUrl("/delivery-areas") },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd(breadcrumbItems)) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            localBusinessJsonLd({
              geo: location ? { latitude: location.latitude, longitude: location.longitude } : null,
              hours,
            }),
          ),
        }}
      />
      <ShopNav theme="navy" />
      <main className="navy-texture min-h-[70vh] pb-20 lg:pb-0">
        <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
          <Breadcrumbs
            theme="navy"
            items={[{ name: "Home", href: "/" }, { name: "Delivery Areas", href: "/delivery-areas" }]}
          />

          <h1 className="mt-4 font-display text-3xl text-navy-ivory sm:text-4xl">
            Fresh fish delivery near Mambakkam
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-navy-muted sm:text-base">
            {SITE.name} delivers within {SITE.deliveryRadiusKm} km of our Mambakkam store — cleaned and
            cut to order, on a delivery slot you choose. We don&apos;t deliver outside this radius, so
            please check your address at checkout before ordering.
          </p>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MapPin className="size-4" /> Our store
                </CardTitle>
              </CardHeader>
              <CardBody className="space-y-2 text-sm">
                <p className="text-text-strong">{storeProfile?.name ?? SITE.name}</p>
                <p className="text-text-muted">
                  {storeProfile?.address_line ?? SITE.address.line}, {storeProfile?.city ?? SITE.address.city}
                  {storeProfile?.pincode ? ` – ${storeProfile.pincode}` : ` – ${SITE.address.pincode}`}
                </p>
                <a
                  href={directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block text-sm font-medium text-ink underline"
                >
                  Get directions
                </a>
                <div className="pt-2">
                  <Button asChild size="sm" variant="secondary">
                    <a href={SITE.phoneHref}>
                      <Phone className="mr-1.5 size-3.5" />
                      {storeProfile?.contact_phone ?? SITE.phoneDisplay}
                    </a>
                  </Button>
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Store hours</CardTitle>
              </CardHeader>
              <CardBody className="space-y-1 text-sm">
                {hours.length === 0 && <p className="text-text-muted">Hours not configured yet.</p>}
                {hours.map((row) => (
                  <div key={row.day_of_week} className="flex justify-between text-text-muted">
                    <span>{DAY_NAMES[row.day_of_week]}</span>
                    <span>
                      {row.is_closed || !row.open_time || !row.close_time
                        ? "Closed"
                        : formatTime(row.open_time) + " – " + formatTime(row.close_time)}
                    </span>
                  </div>
                ))}
              </CardBody>
            </Card>
          </div>

          <h2 className="mt-10 font-display text-xl text-navy-ivory">Areas we deliver to</h2>
          <p className="mt-1 max-w-2xl text-sm text-navy-muted">
            Our real, current delivery zones — the same ones checked automatically at checkout. If your
            area isn&apos;t listed, it means it currently falls outside our {SITE.deliveryRadiusKm} km
            delivery limit.
          </p>

          {activeZones.length === 0 ? (
            <p className="mt-4 text-sm text-navy-muted">Delivery zones aren&apos;t published yet.</p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {activeZones.map((zone) => (
                <Card key={zone.id}>
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between gap-2">
                      {zone.name}
                      <Badge tone="accent">
                        {zone.delivery_fee_paise === 0 ? "Free delivery" : formatPaiseShort(zone.delivery_fee_paise)}
                      </Badge>
                    </CardTitle>
                  </CardHeader>
                  {zone.description && (
                    <CardBody className="text-sm text-text-muted">{zone.description}</CardBody>
                  )}
                </Card>
              ))}
            </div>
          )}

          <div className="mt-10 flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/shop">Order online now</Link>
            </Button>
            <Button asChild variant="secondary">
              <a href={SITE.phoneHref}>Call to check your address</a>
            </Button>
          </div>

          <p className="mt-10 text-xs text-navy-muted">
            Formerly known as {SITE.historicalName}. Same store, same family, now delivering online.
          </p>
        </div>
      </main>
      <Footer />
      <MobileBottomNav theme="navy" />
      <WhatsAppButton phone={SITE.phoneHref.replace("tel:", "")} />
    </>
  );
}
