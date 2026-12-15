import { NextRequest, NextResponse } from "next/server";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../../../../../convex/_generated/api";
import { createConvexServerToken } from "@/lib/convex-server";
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
    const record = await fetchQuery(api.pots.getBySlugServer, {
      serverToken: createConvexServerToken(),
      slug,
    });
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
    if (pot.status === "fulfilling") {
      return NextResponse.json(
        {
          error:
            "Settlement is currently in progress. Wait for Novac to confirm or fail before refunding.",
        },
        { status: 409 },
      );
    }
    if (pot.status === "refunded") {
      return NextResponse.json(
        { error: "This pot has already been refunded." },
        { status: 400 },
      );
    }

    const { configured, liveKeyRejected } = isNovacConfigured();
    if (liveKeyRejected) {
      return NextResponse.json(
        {
          error:
            "Live Novac keys are blocked. Configure Novac Test API keys (nc_testpk_ / nc_testsk_).",
        },
        { status: 403 },
      );
    }

    // Atomically transitions collecting/failed -> refunding (or safely resumes refunding)
    // and returns ONLY remaining "paid" contributions.
    const paidContribs = await fetchMutation(api.pots.markPotRefunding, {
      serverToken: createConvexServerToken(),
      potId: pot._id,
    });

    const refunded: Array<{
      roommateName: string;
      refundReference: string;
      mode: string;
    }> = [];

    for (const contrib of paidContribs) {
      if (!contrib.transactionReference) continue;

      let refundRef = generateNovacReference("RFD");
      let refundMode = "sandbox_fallback";

      if (configured) {
        try {
          const res = await novac.fullRefund(
            contrib.transactionReference,
            `Pot cancelled: ${pot.title}`,
            `Rumi automated roommate refund for ${contrib.roommateName}`,
          );
          if (!res.status) {
            throw new NovacApiError(
              res.message || "Novac refund API rejected the request",
              400,
              res,
            );
          }

          refundRef = res.data?.refundReference || refundRef;
          refundMode = "novac_test";

          await fetchMutation(api.audit.logEvent, {
            serverToken: createConvexServerToken(),
            potId: pot._id,
            potSlug: pot.slug,
            eventType: "refund_initiated",
            endpoint: "POST /api/v1/refund",
            reference: refundRef,
            status: "success",
            summary: `Initiated Novac Test full refund of NGN ${contrib.paidAmount.toLocaleString()} for ${contrib.roommateName}`,
            payloadPreview: JSON.stringify(res).slice(0, 350),
          });
        } catch (err) {
          const msg =
            err instanceof NovacApiError
              ? `${err.message} (HTTP ${err.httpStatus})`
              : err instanceof Error
                ? err.message
                : "Refund failed";

          // Novac Test API may reject refunds on sandbox transactions — log exact response & record sandbox fallback
          await fetchMutation(api.audit.logEvent, {
            serverToken: createConvexServerToken(),
            potId: pot._id,
            potSlug: pot.slug,
            eventType: "refund_initiated",
            endpoint: "POST /api/v1/refund",
            reference: contrib.transactionReference,
            status: "pending",
            summary: `Novac Test Refund API response for ${contrib.roommateName}: ${msg} (recorded sandbox refund)`,
          });
        }
      } else {
        await fetchMutation(api.audit.logEvent, {
          serverToken: createConvexServerToken(),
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
        serverToken: createConvexServerToken(),
        contributionId: contrib._id,
        refundReference: refundRef,
      });

      refunded.push({
        roommateName: contrib.roommateName,
        refundReference: refundRef,
        mode: refundMode,
      });
    }

    const finalized = await fetchMutation(api.pots.finalizePotRefunded, {
      serverToken: createConvexServerToken(),
      potId: pot._id,
    });

    return NextResponse.json({
      status: finalized.finalized ? "refunded" : "refunding",
      refundedCount: refunded.length,
      remainingPaidCount: finalized.remainingPaidCount,
      refunded,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Refund workflow failed" },
      { status: 500 },
    );
  }
}
