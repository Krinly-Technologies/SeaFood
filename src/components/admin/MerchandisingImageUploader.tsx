"use client";

import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/surfaces";

type Kind = "banner_desktop" | "banner_mobile" | "category";

/**
 * Uploads one image and hands the resulting storage path back to its parent
 * form via onUploaded, rather than refreshing the page the way ImageUploader
 * does — the banner/category forms need the path inline, before their own
 * submit, since banners store a path in a plain column, not a join-table row.
 */
export default function MerchandisingImageUploader({
  kind,
  label,
  hint,
  onUploaded,
}: {
  kind: Kind;
  label: string;
  hint: string;
  onUploaded: (path: string) => void;
}) {
  const inputId = `storefront-image-${kind}`;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(
    null,
  );
  const [uploading, setUploading] = useState(false);

  async function handleUpload() {
    setMessage(null);

    const file = fileInputRef.current?.files?.[0];
    if (!(file instanceof File) || file.size === 0) {
      setMessage({ tone: "danger", text: "Choose an image first." });
      return;
    }

    const formData = new FormData();
    formData.set("kind", kind);
    formData.set("file", file);

    setUploading(true);
    const response = await fetch("/api/admin/storefront-images", {
      method: "POST",
      body: formData,
    });

    const result: { ok?: boolean; error?: string; path?: string; bytes?: number } =
      await response.json().catch(() => ({}));

    setUploading(false);

    if (!response.ok || !result.ok || !result.path) {
      setMessage({ tone: "danger", text: result.error ?? "The upload failed." });
      return;
    }

    const kb = result.bytes ? Math.round(result.bytes / 1024) : null;
    setMessage({
      tone: "success",
      text: kb ? `Uploaded and compressed to ${kb} KB of WebP.` : "Uploaded.",
    });

    onUploaded(result.path);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  return (
    <div className="space-y-3">
      <Field label={label} htmlFor={inputId} hint={hint} required>
        <Input
          ref={fileInputRef}
          id={inputId}
          name="file"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="file:mr-3 file:rounded-md file:border-0 file:bg-surface-sunken file:px-3 file:py-1.5 file:text-xs file:font-medium"
        />
      </Field>

      {message && <Notice tone={message.tone}>{message.text}</Notice>}

      <Button type="button" variant="secondary" size="sm" disabled={uploading} onClick={handleUpload}>
        {uploading ? "Uploading…" : "Upload"}
      </Button>
    </div>
  );
}
