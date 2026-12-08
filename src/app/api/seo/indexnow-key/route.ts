import { NextRequest, NextResponse } from "next/server";

// Serves the IndexNow key as its own keyLocation (see lib/services/indexnow.ts
// for why this is used instead of the conventional /<key>.txt root file).
// 404s whenever INDEXNOW_KEY is unset or the requested key doesn't match —
// never echoes an arbitrary query param back.
export async function GET(request: NextRequest) {
  const configuredKey = process.env.INDEXNOW_KEY;
  if (!configuredKey) return new NextResponse("Not found", { status: 404 });

  const requested = request.nextUrl.searchParams.get("key");
  if (requested !== configuredKey) return new NextResponse("Not found", { status: 404 });

  return new NextResponse(configuredKey, {
    status: 200,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
