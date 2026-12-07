import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import sharp from "sharp";

import { getSessionUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_EDGE = 1600;
const BUCKET = "storefront-images";

const KIND_PREFIX: Record<string, string> = {
  banner_desktop: "banners",
  banner_mobile: "banners",
  category: "categories",
};

/**
 * Uploads a banner or category merchandising photo.
 *
 * Modeled on /api/admin/product-images: content type is not trusted, the bytes
 * are decoded with sharp (a non-image file fails there), and everything is
 * re-encoded to WebP, stripping metadata and cutting storage usage. Unlike the
 * product-images route, this one does not insert into any join table — a
 * banner's image columns and a category's image_path are 1:1, not 1:many — it
 * only uploads, converts and returns the path for the calling form to submit.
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
  const kind = formData.get("kind");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file was sent" }, { status: 400 });
  }

  if (typeof kind !== "string" || !(kind in KIND_PREFIX)) {
    return NextResponse.json({ error: "Missing or invalid image kind" }, { status: 400 });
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
  const path = `${KIND_PREFIX[kind]}/${randomUUID()}.webp`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, webp, { contentType: "image/webp", upsert: false });

  if (uploadError) {
    return NextResponse.json({ error: uploadError.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, path, width, height, bytes: webp.byteLength });
}
