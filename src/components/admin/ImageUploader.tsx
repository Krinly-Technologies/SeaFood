"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/surfaces";

export default function ImageUploader({ productId }: { productId: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(
    null,
  );
  const [pending, startTransition] = useTransition();

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);

    const formData = new FormData(event.currentTarget);
    formData.set("product_id", productId);

    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      setMessage({ tone: "danger", text: "Choose an image first." });
      return;
    }

    const response = await fetch("/api/admin/product-images", {
      method: "POST",
      body: formData,
    });

    const result: { ok?: boolean; error?: string; bytes?: number } = await response
      .json()
      .catch(() => ({}));

    if (!response.ok || !result.ok) {
      setMessage({ tone: "danger", text: result.error ?? "The upload failed." });
      return;
    }

    const kb = result.bytes ? Math.round(result.bytes / 1024) : null;
    setMessage({
      tone: "success",
      text: kb ? `Uploaded and compressed to ${kb} KB of WebP.` : "Uploaded.",
    });

    formRef.current?.reset();
    // Refresh the server-rendered image list.
    startTransition(() => router.refresh());
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-4">
      <Field
        label="Photo"
        htmlFor="file"
        hint="JPEG, PNG or WebP, up to 5 MB. Converted to WebP and resized to 1600 px."
        required
      >
        <Input
          name="file"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          required
          className="file:mr-3 file:rounded-md file:border-0 file:bg-surface-sunken file:px-3 file:py-1.5 file:text-xs file:font-medium"
        />
      </Field>

      <Field
        label="Alt text"
        htmlFor="alt_text"
        hint="Describe the photo for screen readers and search."
      >
        <Input name="alt_text" placeholder="e.g. Fresh seer fish steaks on ice" />
      </Field>

      {message && <Notice tone={message.tone}>{message.text}</Notice>}

      <Button type="submit" disabled={pending}>
        {pending ? "Uploading…" : "Upload photo"}
      </Button>
    </form>
  );
}
