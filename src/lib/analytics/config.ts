// GA4/GTM are entirely optional and off by default — every page renders and
// every build succeeds with both unset (see .env.example). Read as plain
// `process.env.NEXT_PUBLIC_*` member expressions (not a dynamic lookup) so
// Next.js inlines the value at build time; this mirrors src/lib/env.ts's own
// comment on why that matters for client-bundled env vars.
export const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID || undefined;
export const GA4_ID = process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID || undefined;

export const ANALYTICS_CONFIGURED = Boolean(GTM_ID || GA4_ID);
