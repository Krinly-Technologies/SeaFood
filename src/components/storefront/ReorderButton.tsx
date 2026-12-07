"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { getReorderLines } from "@/lib/actions/checkout";
import { useCartStore } from "@/lib/cart/store";

export default function ReorderButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const addItem = useCartStore((state) => state.addItem);
  const [loading, setLoading] = useState(false);

  async function handleReorder() {
    setLoading(true);
    const result = await getReorderLines(orderId);
    setLoading(false);

    if (!result.ok) {
      toast.error(result.message);
      return;
    }

    const available = result.data.filter((line) => line.stillAvailable && line.maxQuantity > 0);
    const unavailable = result.data.length - available.length;

    for (const line of available) {
      addItem(
        { ...line, maxQuantity: Math.min(line.maxQuantity, 50) },
        Math.min(line.quantity, line.maxQuantity),
      );
    }

    if (available.length === 0) {
      toast.error("None of these items are available right now.");
      return;
    }

    if (unavailable > 0) {
      toast.warning(`${unavailable} item(s) from this order are no longer available and were skipped.`);
    }

    toast.success("Added to cart");
    router.push("/checkout");
  }

  return (
    <Button variant="secondary" size="sm" onClick={handleReorder} disabled={loading}>
      {loading ? "Checking availability…" : "Reorder"}
    </Button>
  );
}
