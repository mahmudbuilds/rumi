import { connection, NextResponse } from "next/server";
import { isNovacConfigured } from "@/lib/novac";

export async function GET() {
  await connection();
  const status = isNovacConfigured();
  return NextResponse.json({
    ...status,
    convexConnected: Boolean(process.env.NEXT_PUBLIC_CONVEX_URL),
  });
}
