import { NextResponse } from "next/server";
import { isNovacConfigured } from "@/lib/novac";

export async function GET() {
  return NextResponse.json(isNovacConfigured());
}
