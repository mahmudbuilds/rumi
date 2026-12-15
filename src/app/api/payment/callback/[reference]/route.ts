import { connection, NextRequest } from "next/server";
import { handlePaymentCallback } from "@/lib/payment-verification";

/**
 * Novac Checkout Redirect Callback with path-embedded transaction reference.
 * Works both when Novac appends `?reference=...&status=...` AND when Novac
 * redirects to the bare `redirectUrl` without query parameters.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ reference: string }> },
) {
  await connection();
  const { reference } = await context.params;
  return handlePaymentCallback(req, reference);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ reference: string }> },
) {
  await connection();
  const { reference } = await context.params;
  return handlePaymentCallback(req, reference);
}
