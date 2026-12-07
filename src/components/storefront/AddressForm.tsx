"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { LocateFixed } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { resolveZoneForLocation, saveAddress } from "@/lib/actions/checkout";

const AddressMapPicker = dynamic(() => import("./AddressMapPicker"), {
  ssr: false,
  loading: () => <div className="h-64 w-full animate-pulse rounded-xl bg-ink/5" />,
});

// Default pin: Chennai city centre. Adjusted by geolocation, drag, or a map
// click — the server resolves the real zone from whatever point is saved.
const DEFAULT_LAT = 13.0827;
const DEFAULT_LNG = 80.2707;

export type SavedAddress = {
  id: string;
  zoneId: string | null;
  zoneName: string | null;
  deliveryFeePaise: number | null;
  recipientName: string;
  recipientPhone: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  pincode: string;
  lat: number;
  lng: number;
};

export default function AddressForm({ onSaved }: { onSaved: (address: SavedAddress) => void }) {
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [line1, setLine1] = useState("");
  const [line2, setLine2] = useState("");
  const [landmark, setLandmark] = useState("");
  const [pincode, setPincode] = useState("");
  const [lat, setLat] = useState(DEFAULT_LAT);
  const [lng, setLng] = useState(DEFAULT_LNG);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);

  function useMyLocation() {
    if (!("geolocation" in navigator)) {
      toast.error("Your browser does not support location.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLat(position.coords.latitude);
        setLng(position.coords.longitude);
        setLocating(false);
      },
      () => {
        toast.error("Could not get your location — place the pin manually.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  async function handleSave() {
    if (!recipientName.trim() || !recipientPhone.trim() || !line1.trim() || !pincode.trim()) {
      toast.error("Fill in name, phone, address line and pincode.");
      return;
    }

    setSaving(true);
    const result = await saveAddress({
      label: "Home",
      recipientName,
      recipientPhone,
      line1,
      line2: line2 || null,
      landmark: landmark || null,
      city: "Chennai",
      pincode,
      lat,
      lng,
      isDefault: true,
    });
    setSaving(false);

    if (!result.ok) {
      toast.error(result.message);
      return;
    }

    if (!result.data.zoneId) {
      toast.warning("Address saved, but we don't deliver there yet.");
      onSaved({
        id: result.data.id,
        zoneId: null,
        zoneName: null,
        deliveryFeePaise: null,
        recipientName,
        recipientPhone,
        line1,
        line2: line2 || null,
        landmark: landmark || null,
        pincode,
        lat,
        lng,
      });
      return;
    }

    const zone = await resolveZoneForLocation(lat, lng);

    onSaved({
      id: result.data.id,
      zoneId: result.data.zoneId,
      zoneName: zone.zoneName,
      deliveryFeePaise: zone.deliveryFeePaise,
      recipientName,
      recipientPhone,
      line1,
      line2: line2 || null,
      landmark: landmark || null,
      pincode,
      lat,
      lng,
    });
  }

  return (
    <div className="space-y-4 rounded-xl border border-ink/10 bg-surface p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Recipient name" htmlFor="addr-name" required>
          <Input id="addr-name" value={recipientName} onChange={(e) => setRecipientName(e.target.value)} />
        </Field>
        <Field label="Phone number" htmlFor="addr-phone" required>
          <Input
            id="addr-phone"
            value={recipientPhone}
            onChange={(e) => setRecipientPhone(e.target.value)}
            placeholder="+91XXXXXXXXXX"
          />
        </Field>
      </div>
      <Field label="Address line" htmlFor="addr-line1" required>
        <Input id="addr-line1" value={line1} onChange={(e) => setLine1(e.target.value)} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Apartment / floor (optional)" htmlFor="addr-line2">
          <Input id="addr-line2" value={line2} onChange={(e) => setLine2(e.target.value)} />
        </Field>
        <Field label="Landmark (optional)" htmlFor="addr-landmark">
          <Input id="addr-landmark" value={landmark} onChange={(e) => setLandmark(e.target.value)} />
        </Field>
        <Field label="Pincode" htmlFor="addr-pincode" required>
          <Input id="addr-pincode" value={pincode} onChange={(e) => setPincode(e.target.value)} />
        </Field>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="text-sm font-medium text-ink">Pin your location</p>
          <button
            type="button"
            onClick={useMyLocation}
            disabled={locating}
            className="flex items-center gap-1 text-xs font-medium text-ink/70 hover:text-ink disabled:opacity-50"
          >
            <LocateFixed className="size-3.5" />
            {locating ? "Locating…" : "Use my location"}
          </button>
        </div>
        <AddressMapPicker lat={lat} lng={lng} onChange={(newLat, newLng) => {
          setLat(newLat);
          setLng(newLng);
        }} />
        <p className="mt-1 text-xs text-ink/50">Tap or drag the pin to the exact drop-off point.</p>
      </div>

      <Button onClick={handleSave} disabled={saving} className="w-full">
        {saving ? "Checking delivery area…" : "Save address & continue"}
      </Button>
    </div>
  );
}
