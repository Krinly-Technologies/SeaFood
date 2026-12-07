import type { NextConfig } from "next";

// next/image refuses any remote host that isn't explicitly allow-listed. Both
// storage buckets (product-images, storefront-images) are served from the
// same Supabase project URL, so one pattern covers both — derived from the
// env var rather than hardcoded, since local dev (127.0.0.1:5xxxx) and
// production use different hosts.
const supabaseUrl = new URL(
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54421",
);

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: supabaseUrl.protocol.replace(":", "") as "http" | "https",
        hostname: supabaseUrl.hostname,
        port: supabaseUrl.port,
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
