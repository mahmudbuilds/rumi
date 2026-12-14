import { NextResponse } from "next/server";
import { isNovacConfigured } from "@/lib/novac";

export async function GET() {
  const status = isNovacConfigured();
  return NextResponse.json({
    ...status,
    convexConnected: Boolean(process.env.NEXT_PUBLIC_CONVEX_URL),
  });
}
