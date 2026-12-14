import { NextRequest, NextResponse } from "next/server";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../../../../convex/_generated/api";
import { novac } from "@/lib/novac";
import { executePotFulfillment } from "@/lib/fulfillment";

/**
 * Novac Checkout Redirect Callback.
 * Security rule: NEVER trust client query `status`. Always verify server-side
 * via GET /api/v1/checkout/{reference}/verify with NOVAC_SECRET_KEY.
 */
export async function GET(req: NextRequest) {
  const reference =
    req.nextUrl.searchParams.get("reference") ||
    req.nextUrl.searchParams.get("transactionReference") ||
    "";

  const appOrigin =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "") || req.nextUrl.origin;

  if (!reference) {
    return NextResponse.redirect(`${appOrigin}/?payment=missing_reference`);
  }

  try {
    const existing = await fetchQuery(api.pots.getContributionByReference, {
      transactionReference: reference,
    });

    if (!existing) {
      return NextResponse.redirect(
        `${appOrigin}/?payment=unknown_reference&ref=${encodeURIComponent(reference)}`,
      );
    }

    const { contribution, pot } = existing;
    const verification = await novac.verifyCheckoutTransaction(reference);
    const data = verification.data;

    const isValid =
      verification.status === true &&
      data?.status === "successful" &&
      data.transactionReference === reference &&
      data.currency?.toUpperCase() === "NGN" &&
      Number(data.amount) >= contribution.expectedAmount;

    await fetchMutation(api.audit.logEvent, {
      potId: pot._id,
      potSlug: pot.slug,
      eventType: "checkout_verified",
      endpoint: `GET /api/v1/checkout/${reference}/verify`,
      reference,
      status: isValid
        ? "success"
        : data?.status === "pending" || data?.status === "verification_pending"
          ? "pending"
          : "error",
      summary: isValid
        ? `Server-verified NGN ${Number(data.amount).toLocaleString()} from ${contribution.roommateName} (${data.channel ?? "card"} / ${data.domain})`
        : `Verification returned status="${data?.status ?? "unknown"}" for ${contribution.roommateName}`,
      payloadPreview: JSON.stringify({
        status: data?.status,
        amount: data?.amount,
        currency: data?.currency,
        channel: data?.channel,
        domain: data?.domain,
      }),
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

      return NextResponse.redirect(
        `${appOrigin}/pot/${pot.slug}?payment=verified&ref=${encodeURIComponent(reference)}`,
      );
    }

    const stateParam =
      data?.status === "pending" || data?.status === "verification_pending"
        ? "pending"
        : "failed";
    return NextResponse.redirect(
      `${appOrigin}/pot/${pot.slug}?payment=${stateParam}&ref=${encodeURIComponent(reference)}`,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "verification_error";
    await fetchMutation(api.audit.logEvent, {
      eventType: "error",
      endpoint: `GET /api/v1/checkout/${reference}/verify`,
      reference,
      status: "error",
      summary: `Callback verification error: ${msg}`,
    });

    return NextResponse.redirect(
      `${appOrigin}/?payment=error&message=${encodeURIComponent(msg)}`,
    );
  }
}
