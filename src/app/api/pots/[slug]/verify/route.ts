import { NextRequest, NextResponse } from "next/server";
import { isServerConvexConfigured, requireAuthenticatedUser } from "@/lib/auth";
import { verifyAndRecordContributionPayment } from "@/lib/payment-verification";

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

    const { slug } = await context.params;
    const body = (await req.json()) as {
      transactionReference?: string;
      source?: "auto" | "manual";
    };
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
