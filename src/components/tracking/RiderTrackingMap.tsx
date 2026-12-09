"use client";

import { useEffect, useState } from "react";
import L from "leaflet";
import { MapContainer, Marker, TileLayer } from "react-leaflet";
import "leaflet/dist/leaflet.css";

import { createClient } from "@/lib/supabase/client";

const riderIcon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

const STALE_AFTER_MS = 2 * 60 * 1000;

type Position = { lat: number; lng: number; updatedAt: string } | null;

/**
 * Live rider location, read-only. Used by both the admin dispatch map and the
 * customer order-tracking view — RLS on rider_locations (and the
 * v_rider_location_points view over it) already scopes who can see what:
 * admin sees everyone, a rider sees their own row, a customer sees a row
 * only while it is actively pointing at their own dispatched order.
 *
 * Follows the same one-channel, refetch-don't-trust-the-payload pattern as
 * OrderRealtimeInbox.tsx: a change notification just triggers a plain
 * refetch of the lat/lng view, rather than parsing the realtime payload's
 * own geography encoding.
 */
export default function RiderTrackingMap({ riderProfileId }: { riderProfileId: string }) {
  const [position, setPosition] = useState<Position>(null);
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState(0);

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    async function refetch() {
      const { data } = await supabase
        .from("v_rider_location_points")
        .select("lat, lng, updated_at")
        .eq("rider_profile_id", riderProfileId)
        .maybeSingle();

      if (!active) return;
      setPosition(
        data && data.lat !== null && data.lng !== null && data.updated_at !== null
          ? { lat: data.lat, lng: data.lng, updatedAt: data.updated_at }
          : null,
      );
      setLoaded(true);
    }

    refetch();

    const channel = supabase
      .channel(`rider-location-${riderProfileId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "rider_locations", filter: `rider_profile_id=eq.${riderProfileId}` },
        () => refetch(),
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [riderProfileId]);

  // `Date.now()` is impure, so it is never called directly at render time.
  // Instead, `now` is a tick kept fresh by this effect, and the "stale" check
  // below is a pure comparison against that stored value.
  useEffect(() => {
    const update = () => setNow(Date.now());
    const immediate = setTimeout(update, 0);
    const interval = setInterval(update, 15_000);
    return () => {
      clearTimeout(immediate);
      clearInterval(interval);
    };
  }, []);

  if (!loaded) {
    return <div className="flex h-64 items-center justify-center text-sm text-text-muted">Loading map…</div>;
  }

  if (!position) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-1 rounded-xl border border-line bg-surface-sunken text-center text-sm text-text-muted">
        <p>No live location yet.</p>
        <p className="text-xs text-text-faint">
          The rider&apos;s position appears once they&apos;re out for delivery.
        </p>
      </div>
    );
  }

  const isStale = now > 0 && now - new Date(position.updatedAt).getTime() > STALE_AFTER_MS;

  return (
    <div className="relative h-64 w-full overflow-hidden rounded-xl border border-ink/15">
      {isStale && (
        <span className="absolute top-2 right-2 z-[1000] rounded-full bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning">
          Last seen a while ago
        </span>
      )}
      <MapContainer center={[position.lat, position.lng]} zoom={15} className="h-full w-full">
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution="&copy; OpenStreetMap contributors"
        />
        <Marker position={[position.lat, position.lng]} icon={riderIcon} />
      </MapContainer>
    </div>
  );
}
