import { NextRequest, NextResponse } from "next/server";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../../../../../convex/_generated/api";
import {
  NovacApiError,
  generateNovacReference,
  isNovacConfigured,
  novac,
} from "@/lib/novac";
import { isServerConvexConfigured, requireAuthenticatedUser } from "@/lib/auth";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const authResult = await requireAuthenticatedUser(
      "Sign in to your rumi account to manage pot refunds.",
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
    const record = await fetchQuery(api.pots.getBySlug, { slug });
    if (!record) {
      return NextResponse.json({ error: "Pot not found" }, { status: 404 });
    }

    const { pot } = record;
    const isOrganizerByUserId =
      Boolean(pot.creatorUserId) &&
      pot.creatorUserId === authResult.user.userId;
    const isOrganizerByEmail =
      Boolean(authResult.user.email) &&
      pot.creatorEmail.toLowerCase() === authResult.user.email.toLowerCase();

    if (!isOrganizerByUserId && !isOrganizerByEmail) {
      return NextResponse.json(
        {
          error:
            "Only the pot organizer who created this pot can cancel and refund everyone.",
        },
        { status: 403 },
      );
    }

    if (pot.status === "fulfilled") {
      return NextResponse.json(
        { error: "Cannot refund a pot that has already been fulfilled." },
        { status: 400 },
      );
    }
    if (pot.status === "refunded" || pot.status === "refunding") {
      return NextResponse.json(
        { error: "Refunds have already been initiated for this pot." },
        { status: 400 },
      );
    }

    const paidContribs = await fetchMutation(api.pots.markPotRefunding, {
      potId: pot._id,
    });

    const { configured, mode } = isNovacConfigured();
    const refunded: Array<{
      roommateName: string;
      refundReference: string;
      mode: string;
    }> = [];

    for (const contrib of paidContribs) {
      if (!contrib.transactionReference) continue;

      let refundRef = generateNovacReference("RFD");
      let refundMode = "sandbox_fallback";

      if (configured && !contrib.transactionReference.startsWith("RUMI-DEMO-")) {
        try {
          const res = await novac.fullRefund(
            contrib.transactionReference,
            `Pot cancelled: ${pot.title}`,
            `Rumi automated roommate refund for ${contrib.roommateName}`,
          );
          refundRef = res.data?.refundReference || refundRef;
          refundMode = "live_novac";

          await fetchMutation(api.audit.logEvent, {
            potId: pot._id,
            potSlug: pot.slug,
            eventType: "refund_initiated",
            endpoint: "POST /api/v1/refund",
            reference: refundRef,
            status: "success",
            summary: `Initiated Novac full refund of NGN ${contrib.paidAmount.toLocaleString()} for ${contrib.roommateName}`,
            payloadPreview: JSON.stringify(res).slice(0, 350),
          });
        } catch (err) {
          const msg =
            err instanceof NovacApiError
              ? `${err.message} (HTTP ${err.httpStatus})`
              : err instanceof Error
                ? err.message
                : "Refund failed";

          await fetchMutation(api.audit.logEvent, {
            potId: pot._id,
            potSlug: pot.slug,
            eventType: "refund_initiated",
            endpoint: "POST /api/v1/refund",
            reference: contrib.transactionReference,
            status: mode === "live" ? "error" : "pending",
            summary: `Novac Refund API response for ${contrib.roommateName}: ${msg}`,
          });

          if (mode === "live") {
            return NextResponse.json({ error: msg }, { status: 502 });
          }
        }
      } else {
        await fetchMutation(api.audit.logEvent, {
          potId: pot._id,
          potSlug: pot.slug,
          eventType: "refund_initiated",
          endpoint: "POST /api/v1/refund",
          reference: refundRef,
          status: "success",
          summary: `Recorded sandbox refund of NGN ${contrib.paidAmount.toLocaleString()} for ${contrib.roommateName}`,
        });
      }

      await fetchMutation(api.pots.markContributionRefunded, {
        contributionId: contrib._id,
        refundReference: refundRef,
      });

      refunded.push({
        roommateName: contrib.roommateName,
        refundReference: refundRef,
        mode: refundMode,
      });
    }

    await fetchMutation(api.pots.finalizePotRefunded, { potId: pot._id });

    return NextResponse.json({
      status: "refunded",
      refundedCount: refunded.length,
      refunded,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Refund workflow failed" },
      { status: 500 },
    );
  }
}
