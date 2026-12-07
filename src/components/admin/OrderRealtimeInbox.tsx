"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Volume2, VolumeX } from "lucide-react";
import { toast } from "sonner";

import { createClient } from "@/lib/supabase/client";

// Realtime is used selectively, per CLAUDE.md's cost constraints: one channel,
// one table, only while an admin has this page open — not a general pub/sub
// layer. public.orders is published for exactly this (see the Phase 2 migration).
function playChime() {
  const AudioContextCtor =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextCtor) return;

  const ctx = new AudioContextCtor();
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = "sine";
  oscillator.frequency.value = 880;
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.4);
  oscillator.connect(gain);
  gain.connect(ctx.destination);
  oscillator.start();
  oscillator.stop(ctx.currentTime + 0.4);
}

export default function OrderRealtimeInbox() {
  const router = useRouter();
  const [soundOn, setSoundOn] = useState(true);
  const soundOnRef = useRef(soundOn);

  useEffect(() => {
    soundOnRef.current = soundOn;
  }, [soundOn]);

  useEffect(() => {
    const stored = localStorage.getItem("afw-admin-order-sound");
    const applyStoredPreference = () => setSoundOn(false);
    if (stored === "off") applyStoredPreference();
  }, []);

  useEffect(() => {
    const supabase = createClient();

    const channel = supabase
      .channel("admin-orders")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "orders" },
        (payload) => {
          const orderNumber = (payload.new as { order_number?: string }).order_number;
          toast.success(`New order${orderNumber ? ` ${orderNumber}` : ""}`, {
            description: "A new Cash on Delivery order just came in.",
          });
          if (soundOnRef.current) playChime();
          router.refresh();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [router]);

  function toggleSound() {
    setSoundOn((prev) => {
      const next = !prev;
      localStorage.setItem("afw-admin-order-sound", next ? "on" : "off");
      return next;
    });
  }

  return (
    <button
      type="button"
      onClick={toggleSound}
      className="flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-xs text-text-muted hover:text-text-strong"
      title={soundOn ? "New-order sound is on" : "New-order sound is off"}
    >
      {soundOn ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5" />}
      {soundOn ? "Sound on" : "Sound off"}
    </button>
  );
}
