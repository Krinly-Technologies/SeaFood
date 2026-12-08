import Script from "next/script";

import { GA4_ID, GTM_ID } from "@/lib/analytics/config";

// Renders nothing when neither env var is set — see .env.example and
// SEO_SETUP.md. When one is set:
//  - dataLayer is initialized and Consent Mode v2 defaults to "denied" for
//    every signal, before either container/tag loads, per Google's own
//    integration requirement (the ConsentBanner later calls
//    lib/analytics/consent.ts's setStoredConsent to update it).
//  - GTM, if configured, loads its own tags (including GA4, if the container
//    is set up to fire it) — GA4_ID's direct gtag.js snippet only loads when
//    GTM_ID is absent, so the two are never both injected redundantly.
export default function AnalyticsScripts() {
  if (!GTM_ID && !GA4_ID) return null;

  return (
    <>
      <Script
        id="afw-consent-default"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: `window.dataLayer=window.dataLayer||[];function gtag(){window.dataLayer.push(arguments);}window.gtag=gtag;gtag('consent','default',{ad_storage:'denied',analytics_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',wait_for_update:500});`,
        }}
      />
      {GTM_ID && (
        <Script
          id="afw-gtm"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${GTM_ID}');`,
          }}
        />
      )}
      {GA4_ID && !GTM_ID && (
        <>
          <Script strategy="afterInteractive" src={`https://www.googletagmanager.com/gtag/js?id=${GA4_ID}`} />
          <Script
            id="afw-ga4"
            strategy="afterInteractive"
            dangerouslySetInnerHTML={{ __html: `gtag('js', new Date());gtag('config','${GA4_ID}',{send_page_view:true});` }}
          />
        </>
      )}
    </>
  );
}

export function GtmNoscript() {
  if (!GTM_ID) return null;
  return (
    <noscript>
      <iframe
        src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
        height="0"
        width="0"
        style={{ display: "none", visibility: "hidden" }}
        title="gtm"
      />
    </noscript>
  );
}
