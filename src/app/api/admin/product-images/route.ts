import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import sharp from "sharp";

import { getSessionUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_EDGE = 1600;
const BUCKET = "product-images";

/**
 * Uploads a product photo.
 *
 * The declared content type is not trusted: the bytes are decoded with sharp, and
 * a file that is not a real raster image fails there. Everything is re-encoded to
 * WebP, which both strips metadata (including any GPS EXIF) and cuts the size that
 * counts against the storage quota.
 *
 * Uses the request-scoped client, so the admin-only storage policy applies — the
 * service-role key is deliberately not involved.
 */
export async function POST(request: NextRequest) {
  const user = await getSessionUser();

  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  if (user.role !== "admin") {
    return NextResponse.json({ error: "Not authorised" }, { status: 403 });
  }

  const formData = await request.formData();
  const file = formData.get("file");
  const productId = formData.get("product_id");
  const altText = formData.get("alt_text");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file was sent" }, { status: 400 });
  }

  if (typeof productId !== "string" || productId.length === 0) {
    return NextResponse.json({ error: "Missing the product" }, { status: 400 });
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: `That image is larger than ${MAX_BYTES / 1024 / 1024} MB` },
      { status: 413 },
    );
  }

  let webp: Buffer;
  let width: number | undefined;
  let height: number | undefined;

  try {
    const input = Buffer.from(await file.arrayBuffer());

    const pipeline = sharp(input, { failOn: "error" })
      .rotate() // honour EXIF orientation before the metadata is dropped
      .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 });

    const output = await pipeline.toBuffer({ resolveWithObject: true });
    webp = output.data;
    width = output.info.width;
    height = output.info.height;
  } catch {
    return NextResponse.json(
      { error: "That file could not be read as an image" },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const path = `products/${productId}/${randomUUID()}.webp`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, webp, { contentType: "image/webp", upsert: false });

  if (uploadError) {
    return NextResponse.json({ error: uploadError.message }, { status: 400 });
  }

  // First photo for a product becomes the primary one.
  const { count } = await supabase
    .from("product_images")
    .select("id", { count: "exact", head: true })
    .eq("product_id", productId);

  const { error: insertError } = await supabase.from("product_images").insert({
    product_id: productId,
    storage_path: path,
    alt_text: typeof altText === "string" && altText.trim() !== "" ? altText.trim() : null,
    width,
    height,
    byte_size: webp.byteLength,
    is_primary: (count ?? 0) === 0,
  });

  if (insertError) {
    // Do not leave an orphaned object behind in the bucket.
    await supabase.storage.from(BUCKET).remove([path]);
    return NextResponse.json({ error: insertError.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, path, width, height, bytes: webp.byteLength });
}
