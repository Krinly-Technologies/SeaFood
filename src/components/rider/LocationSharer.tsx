"use client";

import { useEffect, useRef, useState } from "react";

import { createClient } from "@/lib/supabase/client";

const PING_INTERVAL_MS = 25_000;

type Status = "sharing" | "denied" | "offline";

/**
 * Shares the rider's GPS position while they have an order out for delivery.
 *
 * Deliberately foreground-only: `watchPosition` and this whole component stop
 * the instant the tab is backgrounded (`visibilitychange`/`pagehide`) or the
 * browser is closed — a PWA has no background-location API without a native
 * wrapper app, which this project does not build (see CLAUDE.md's "no
 * separate native application" stance). A rider who puts the phone away mid-
 * route simply stops updating until they reopen the tab; the admin and
 * customer tracking maps already treat a stale ping as "last seen a while
 * ago" rather than assuming continuous coverage.
 *
 * Writes are throttled to one every ~25s, not on every raw `watchPosition`
 * event (which can fire several times a second) — `ping_rider_location`
 * itself re-validates the rider has a dispatched order server-side, so this
 * component's `activeOrderId` prop is only ever a hint, never trusted alone.
 */
export default function LocationSharer({ activeOrderId }: { activeOrderId: string | null }) {
  const [status, setStatus] = useState<Status | null>(null);
  const lastSentAt = useRef(0);
  const watchId = useRef<number | null>(null);
  const supported = typeof navigator !== "undefined" && "geolocation" in navigator;

  useEffect(() => {
    if (!activeOrderId || !("geolocation" in navigator)) return;

    const supabase = createClient();
    let paused = false;

    function send(position: GeolocationPosition) {
      const now = Date.now();
      if (now - lastSentAt.current < PING_INTERVAL_MS) return;
      lastSentAt.current = now;

      supabase
        .rpc("ping_rider_location", {
          p_lat: position.coords.latitude,
          p_lng: position.coords.longitude,
          p_accuracy_m: position.coords.accuracy ?? undefined,
          p_heading: position.coords.heading ?? undefined,
          p_speed_mps: position.coords.speed ?? undefined,
          p_order_id: activeOrderId ?? undefined,
        })
        .then(({ error }) => {
          setStatus(error ? "offline" : "sharing");
        });
    }

    function handlePosition(position: GeolocationPosition) {
      if (!paused) send(position);
    }

    function handleError(error: GeolocationPositionError) {
      setStatus(error.code === error.PERMISSION_DENIED ? "denied" : "offline");
    }

    watchId.current = navigator.geolocation.watchPosition(handlePosition, handleError, {
      enableHighAccuracy: true,
      maximumAge: 10_000,
    });

    function handleVisibility() {
      paused = document.visibilityState !== "visible";
    }
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pagehide", handleVisibility);

    return () => {
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", handleVisibility);
    };
  }, [activeOrderId]);

  if (!activeOrderId || !supported || status === null) return null;

  if (status === "denied") {
    return (
      <p className="rounded-lg bg-warning-soft px-3 py-2 text-xs font-medium text-warning">
        Location access is off — turn it on in your browser settings so the store can
        see you&apos;re on the way.
      </p>
    );
  }

  return (
    <p className="flex items-center gap-1.5 text-xs text-text-faint">
      <span
        className={`size-1.5 rounded-full ${status === "sharing" ? "bg-success" : "bg-warning"}`}
        aria-hidden
      />
      {status === "sharing" ? "Sharing your location" : "Location paused — check your connection"}
    </p>
  );
}
