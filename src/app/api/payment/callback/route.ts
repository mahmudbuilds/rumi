import { connection, NextRequest } from "next/server";
import { handlePaymentCallback } from "@/lib/payment-verification";

/**
 * Novac Checkout Redirect Callback (query-parameter fallback route).
 * Security rule: NEVER trust client query `status`. Always verify server-side
 * via Novac Verify API with NOVAC_SECRET_KEY.
 */
export async function GET(req: NextRequest) {
  await connection();
  return handlePaymentCallback(req);
}

export async function POST(req: NextRequest) {
  await connection();
  return handlePaymentCallback(req);
}
