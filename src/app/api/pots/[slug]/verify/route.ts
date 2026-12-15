import { NextRequest, NextResponse } from "next/server";
import {
  isServerConvexConfigured,
  parseJsonObject,
  requireAuthenticatedUser,
} from "@/lib/auth";
import { verifyAndRecordContributionPayment } from "@/lib/payment-verification";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const authResult = await requireAuthenticatedUser(
      "Sign in to your rumi account to verify pot payments.",
    );
    if (!authResult.ok) {
      return authResult.response;
    }

    if (!isServerConvexConfigured()) {
      return NextResponse.json(
        { error: "Database is not configured for this deployment." },
        { status: 503 },
      );
    }

    const rl = checkRateLimit(
      `verify:${authResult.user.userId}`,
      45,
      60 * 1000,
    );
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many verification checks. Wait a moment and try again." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
      );
    }

    const { slug } = await context.params;
    const parsed = await parseJsonObject<{
      transactionReference?: string;
      source?: "auto" | "manual";
    }>(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;

    const reference = body.transactionReference?.trim();
    const source = body.source === "auto" ? "auto" : "manual";

    if (!reference) {
      return NextResponse.json(
        { error: "Missing transactionReference" },
        { status: 400 },
      );
    }

    const result = await verifyAndRecordContributionPayment({
      reference,
      expectedPotSlug: slug,
      source,
    });

    if (result.outcome === "not_found") {
      return NextResponse.json(
        { error: "Transaction reference does not match this pot." },
        { status: 404 },
      );
    }

    if (result.outcome === "verified") {
      return NextResponse.json({
        verified: true,
        status: "successful",
        alreadyProcessed: result.alreadyProcessed,
      });
    }

    if (result.outcome === "late_payment") {
      return NextResponse.json(
        {
          verified: false,
          status: result.status,
          error: `This pot is already ${result.status}. The late payment was logged and was not applied to the pot.`,
        },
        { status: 409 },
      );
    }

    return NextResponse.json({
      verified: false,
      status: result.status,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Verification failed" },
      { status: 500 },
    );
  }
}
