"use client";

import { useEffect, useState } from "react";

import { createClient } from "@/lib/supabase/client";

// Module-level cache: the threshold changes only when an admin edits it, so
// one fetch per page load (shared across every CartDrawer/MobileBottomNav
// mount) is plenty — not a per-component round trip.
let cached: { value: number | null } | null = null;
let pending: Promise<number | null> | null = null;

async function fetchThreshold(): Promise<number | null> {
  if (cached) return cached.value;
  if (!pending) {
    const supabase = createClient();
    pending = Promise.resolve(supabase.rpc("get_free_delivery_threshold")).then(
      ({ data, error }) => {
        const value = error ? null : (data ?? null);
        cached = { value };
        return value;
      },
    );
  }
  return pending;
}

/** Null while loading or when the admin has not configured one. */
export function useFreeDeliveryThreshold(): number | null {
  const [threshold, setThreshold] = useState<number | null>(cached?.value ?? null);

  useEffect(() => {
    let cancelled = false;
    fetchThreshold().then((value) => {
      if (!cancelled) setThreshold(value);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return threshold;
}
