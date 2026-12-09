"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet-draw/dist/leaflet.draw.css";
import "leaflet-draw";
import { MapContainer, TileLayer, useMap } from "react-leaflet";

// Same free OpenStreetMap tile source as the customer address picker
// (src/components/storefront/AddressMapPicker.tsx) — no API key, no paid
// Maps provider, per CLAUDE.md's "no paid infrastructure" rule.
const markerIcon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

const CHENNAI_CENTER: [number, number] = [12.9716, 80.1900];

function RadiusEditor({
  lat,
  lng,
  radiusM,
  onChange,
}: {
  lat: number;
  lng: number;
  radiusM: number;
  onChange: (next: { lat: number; lng: number; radiusM: number }) => void;
}) {
  const map = useMap();
  const centerRef = useRef<L.Marker | null>(null);
  const circleRef = useRef<L.Circle | null>(null);
  const handleRef = useRef<L.Marker | null>(null);

  useEffect(() => {
    const center = L.latLng(lat, lng);

    const circle = L.circle(center, {
      radius: radiusM,
      color: "#0f3d3e",
      weight: 2,
      fillColor: "#0f3d3e",
      fillOpacity: 0.12,
    }).addTo(map);
    circleRef.current = circle;

    const centerMarker = L.marker(center, { icon: markerIcon, draggable: true }).addTo(map);
    centerRef.current = centerMarker;

    // A small handle on the circle's eastern edge, dragged to resize the
    // radius — the standard "editable circle" pattern Leaflet itself has no
    // built-in control for (leaflet-draw only edits circles it created).
    const handleIcon = L.divIcon({
      className: "",
      html: '<div style="width:14px;height:14px;border-radius:9999px;background:#b68a3b;border:2px solid white;box-shadow:0 1px 3px rgba(0,0,0,.4);cursor:ew-resize"></div>',
      iconSize: [14, 14],
      iconAnchor: [7, 7],
    });
    const edgeLatLng = destinationPoint(center, 90, radiusM);
    const handle = L.marker(edgeLatLng, { icon: handleIcon, draggable: true }).addTo(map);
    handleRef.current = handle;

    const emit = () => {
      const c = centerMarker.getLatLng();
      const r = Math.round(c.distanceTo(handle.getLatLng()));
      onChange({ lat: c.lat, lng: c.lng, radiusM: Math.max(1, r) });
    };

    centerMarker.on("drag", () => {
      const c = centerMarker.getLatLng();
      circle.setLatLng(c);
      const r = circle.getRadius();
      handle.setLatLng(destinationPoint(c, 90, r));
    });
    centerMarker.on("dragend", emit);

    handle.on("drag", () => {
      const c = centerMarker.getLatLng();
      const r = c.distanceTo(handle.getLatLng());
      circle.setRadius(Math.max(1, r));
    });
    handle.on("dragend", emit);

    map.on("click", (e: L.LeafletMouseEvent) => {
      centerMarker.setLatLng(e.latlng);
      circle.setLatLng(e.latlng);
      handle.setLatLng(destinationPoint(e.latlng, 90, circle.getRadius()));
      emit();
    });

    map.setView(center, map.getZoom() < 11 ? 13 : map.getZoom());

    return () => {
      circle.remove();
      centerMarker.remove();
      handle.remove();
      map.off("click");
    };
    // Only re-run the setup when the map instance changes — drag handlers
    // update the circle/handle imperatively, not via React state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);

  return null;
}

function destinationPoint(from: L.LatLng, bearingDeg: number, distanceM: number): L.LatLng {
  const R = 6378137;
  const bearing = (bearingDeg * Math.PI) / 180;
  const lat1 = (from.lat * Math.PI) / 180;
  const lng1 = (from.lng * Math.PI) / 180;
  const angularDistance = distanceM / R;

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angularDistance) +
      Math.cos(lat1) * Math.sin(angularDistance) * Math.cos(bearing),
  );
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(bearing) * Math.sin(angularDistance) * Math.cos(lat1),
      Math.cos(angularDistance) - Math.sin(lat1) * Math.sin(lat2),
    );

  return L.latLng((lat2 * 180) / Math.PI, ((lng2 * 180) / Math.PI + 540) % 360 - 180);
}

function PolygonEditor({
  initialGeoJson,
  onChange,
}: {
  initialGeoJson: string | null;
  onChange: (geoJson: string | null) => void;
}) {
  const map = useMap();
  const drawnItemsRef = useRef<L.FeatureGroup | null>(null);

  useEffect(() => {
    const drawnItems = new L.FeatureGroup();
    drawnItemsRef.current = drawnItems;
    map.addLayer(drawnItems);

    if (initialGeoJson) {
      try {
        const parsed = JSON.parse(initialGeoJson);
        const layer = L.geoJSON(parsed);
        layer.eachLayer((l) => drawnItems.addLayer(l));
        const bounds = drawnItems.getBounds();
        if (bounds.isValid()) map.fitBounds(bounds, { maxZoom: 15 });
      } catch {
        // Malformed stored GeoJSON — start from an empty map rather than crash.
      }
    }

    const drawControl = new L.Control.Draw({
      position: "topright",
      draw: {
        polygon: {
          allowIntersection: false,
          showArea: true,
          shapeOptions: { color: "#0f3d3e", weight: 2, fillOpacity: 0.12 },
        },
        // Only a drawn boundary makes sense here — the radius shape above
        // already covers circles, and markers/lines/rectangles aren't a
        // deliverable "area" this zone model can store.
        marker: false,
        circle: false,
        circlemarker: false,
        polyline: false,
        rectangle: false,
      },
      edit: {
        featureGroup: drawnItems,
        remove: true,
      },
    });
    map.addControl(drawControl);

    const emit = () => {
      const features = drawnItems.toGeoJSON() as GeoJSON.FeatureCollection;
      if (features.features.length === 0) {
        onChange(null);
        return;
      }
      // One polygon is the common case; more than one drawn shape is stored
      // as a MultiPolygon so admin_upsert_delivery_zone's single boundary
      // column can still hold it.
      if (features.features.length === 1) {
        onChange(JSON.stringify(features.features[0].geometry));
      } else {
        const coordinates = features.features
          .map((f) => f.geometry)
          .filter((g): g is GeoJSON.Polygon => g.type === "Polygon")
          .map((g) => g.coordinates);
        onChange(JSON.stringify({ type: "MultiPolygon", coordinates }));
      }
    };

    map.on(L.Draw.Event.CREATED, (e: L.LeafletEvent) => {
      drawnItems.addLayer((e as L.DrawEvents.Created).layer);
      emit();
    });
    map.on(L.Draw.Event.EDITED, emit);
    map.on(L.Draw.Event.DELETED, emit);

    return () => {
      map.removeControl(drawControl);
      map.removeLayer(drawnItems);
      map.off(L.Draw.Event.CREATED);
      map.off(L.Draw.Event.EDITED);
      map.off(L.Draw.Event.DELETED);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);

  return null;
}

export function RadiusZoneMap({
  lat,
  lng,
  radiusM,
  onChange,
}: {
  lat: number | null;
  lng: number | null;
  radiusM: number | null;
  onChange: (next: { lat: number; lng: number; radiusM: number }) => void;
}) {
  const center: [number, number] =
    lat !== null && lng !== null ? [lat, lng] : CHENNAI_CENTER;

  return (
    <div className="h-80 w-full overflow-hidden rounded-xl border border-line">
      <MapContainer center={center} zoom={13} className="h-full w-full">
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution="&copy; OpenStreetMap contributors"
        />
        <RadiusEditor lat={center[0]} lng={center[1]} radiusM={radiusM ?? 3000} onChange={onChange} />
      </MapContainer>
      <p className="mt-2 text-xs text-text-muted">
        Click anywhere to move the zone, drag the gold handle to resize it.
      </p>
    </div>
  );
}

export function PolygonZoneMap({
  initialGeoJson,
  onChange,
}: {
  initialGeoJson: string | null;
  onChange: (geoJson: string | null) => void;
}) {
  return (
    <div className="h-80 w-full overflow-hidden rounded-xl border border-line">
      <MapContainer center={CHENNAI_CENTER} zoom={12} className="h-full w-full">
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution="&copy; OpenStreetMap contributors"
        />
        <PolygonEditor initialGeoJson={initialGeoJson} onChange={onChange} />
      </MapContainer>
      <p className="mt-2 text-xs text-text-muted">
        Use the polygon tool (top right of the map) to draw the serviceable boundary, then
        drag its corners to adjust. The edit/delete tools below it let you reshape or clear it.
      </p>
    </div>
  );
}
