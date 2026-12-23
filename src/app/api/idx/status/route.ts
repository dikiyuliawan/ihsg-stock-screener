import { NextResponse } from "next/server";
import { isPanggilConfigured } from "@/lib/panggil/client";
import { getMemoryCacheSize } from "@/lib/panggil/cache";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    {
      configured: isPanggilConfigured(),
      provider: "panggil.net",
      maxChargeIdr: 0,
      cacheEntries: getMemoryCacheSize(),
    },
    {
      headers: { "Cache-Control": "no-store" },
    }
  );
}
