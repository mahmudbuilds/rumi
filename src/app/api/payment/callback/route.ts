import { NextRequest, NextResponse } from "next/server";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../../../convex/_generated/api";
import { executePotFulfillment } from "@/lib/fulfillment";
import { NovacApiError, novac } from "@/lib/novac";

export async function GET(request: NextRequest) {
  const reference =
    request.nextUrl.searchParams.get("reference") ||
    request.nextUrl.searchParams.get("transactionReference") ||
    "";

  const appOrigin =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "") ||
    request.nextUrl.origin;

  if (!reference) {
    return NextResponse.redirect(`${appOrigin}/?payment=missing_reference`);
  }

  try {
    const existing = await fetchQuery(api.pots.getContributionByReference, {
      transactionReference: reference,
    });

    // Always verify server-side with NOVAC_SECRET_KEY — NEVER trust query `?status=`
    const verification = await novac.verifyCheckoutTransaction(reference);
    const data = verification.data;

    const potSlug = existing?.pot.slug ?? "";

    await fetchMutation(api.audit.logEvent, {
      potId: existing?.pot._id,
      potSlug: potSlug || undefined,
      eventType: "checkout_verified",
      endpoint: `GET /api/v1/checkout/${reference}/verify`,
      reference,
      status:
        verification.status && data?.status === "successful"
          ? "success"
          : data?.status === "pending" || data?.status === "verification_pending"
            ? "pending"
            : "error",
      summary: `Server verified ref ${reference}: status=${data?.status ?? "unknown"}, amount=NGN ${data?.amount ?? 0}, channel=${data?.channel ?? "n/a"}`,
      payloadPreview: JSON.stringify({
        status: data?.status,
        amount: data?.amount,
        currency: data?.currency,
        channel: data?.channel,
        domain: data?.domain,
      }),
    });

    if (
      verification.status &&
      data?.status === "successful" &&
      data.currency === "NGN" &&
      existing
    ) {
      const recorded = await fetchMutation(api.pots.recordVerifiedPayment, {
        transactionReference: reference,
        amount: Number(data.amount),
        channel: data.channel,
        domain: data.domain,
      });

      if (recorded.shouldFulfill) {
        await executePotFulfillment(recorded.potSlug);
      }

      return NextResponse.redirect(
        `${appOrigin}/pot/${encodeURIComponent(recorded.potSlug)}?payment=verified&ref=${encodeURIComponent(reference)}`,
      );
    }

    const targetPath = potSlug
      ? `/pot/${encodeURIComponent(potSlug)}?payment=${encodeURIComponent(data?.status || "pending")}&ref=${encodeURIComponent(reference)}`
      : `/?payment=${encodeURIComponent(data?.status || "pending")}`;

    return NextResponse.redirect(`${appOrigin}${targetPath}`);
  } catch (err) {
    const message =
      err instanceof NovacApiError ? err.message : "Verification error";
    await fetchMutation(api.audit.logEvent, {
      eventType: "error",
      endpoint: `GET /api/v1/checkout/${reference}/verify`,
      reference,
      status: "error",
      summary: `Callback verification failed: ${message}`,
    });

    return NextResponse.redirect(
      `${appOrigin}/?payment=verify_error&ref=${encodeURIComponent(reference)}`,
    );
  }
}
