import { NextRequest, NextResponse } from "next/server";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../../../../../convex/_generated/api";
import { novac } from "@/lib/novac";
import { executePotFulfillment } from "@/lib/fulfillment";
import { isServerConvexConfigured, requireAuthenticatedUser } from "@/lib/auth";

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
    const body = (await req.json()) as { transactionReference?: string };
    const reference = body.transactionReference?.trim();

    if (!reference) {
      return NextResponse.json(
        { error: "Missing transactionReference" },
        { status: 400 },
      );
    }

    const existing = await fetchQuery(api.pots.getContributionByReference, {
      transactionReference: reference,
    });
    if (!existing || existing.pot.slug !== slug) {
      return NextResponse.json(
        { error: "Transaction reference does not match this pot." },
        { status: 404 },
      );
    }

    const verification = await novac.verifyCheckoutTransaction(reference);
    const data = verification.data;
    const isValid =
      verification.status === true &&
      data?.status === "successful" &&
      data.transactionReference === reference &&
      data.currency?.toUpperCase() === "NGN" &&
      Number(data.amount) >= existing.contribution.expectedAmount;

    await fetchMutation(api.audit.logEvent, {
      potId: existing.pot._id,
      potSlug: slug,
      eventType: "checkout_verified",
      endpoint: `GET /api/v1/checkout/${reference}/verify`,
      reference,
      status: isValid ? "success" : "pending",
      summary: isValid
        ? `Manual re-verify confirmed NGN ${Number(data.amount).toLocaleString()} for ${existing.contribution.roommateName}`
        : `Manual re-verify returned status="${data?.status ?? "pending"}"`,
    });

    if (isValid) {
      const recorded = await fetchMutation(api.pots.recordVerifiedPayment, {
        transactionReference: reference,
        amount: Number(data.amount),
        channel: data.channel || "card",
        domain: data.domain || "test",
      });
      if (recorded.shouldFulfill) {
        await executePotFulfillment(recorded.potSlug);
      }
      return NextResponse.json({ verified: true, status: "successful" });
    }

    return NextResponse.json({
      verified: false,
      status: data?.status ?? "pending",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Verification failed" },
      { status: 500 },
    );
  }
}
