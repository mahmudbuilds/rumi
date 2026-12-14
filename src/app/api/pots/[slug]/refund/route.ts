import { NextRequest, NextResponse } from "next/server";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../../../../../convex/_generated/api";
import {
  NovacApiError,
  generateNovacReference,
  isNovacConfigured,
  novac,
} from "@/lib/novac";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const record = await fetchQuery(api.pots.getBySlug, { slug });
    if (!record) {
      return NextResponse.json({ error: "Pot not found." }, { status: 404 });
    }

    const { pot } = record;
    if (pot.status === "fulfilled") {
      return NextResponse.json(
        { error: "Fulfilled pots cannot be refunded." },
        { status: 409 },
      );
    }

    const paidContributions = await fetchMutation(api.pots.markPotRefunding, {
      potId: pot._id,
    });

    const { configured, mode } = isNovacConfigured();
    const refundedItems: Array<{
      roommateName: string;
      refundReference: string;
      status: string;
    }> = [];

    for (const contrib of paidContributions) {
      const txRef = contrib.transactionReference;
      if (!txRef) continue;

      let refundRef = generateNovacReference("RFND");
      let statusLabel = "refunded";

      if (configured && !txRef.startsWith("RUMI-DEMO-")) {
        try {
          const res = await novac.fullRefund(
            txRef,
            `Rumi pot "${pot.title}" cancelled before target was reached`,
            `Auto-refund for pot ${pot.slug}`,
          );
          refundRef = res.data?.refundReference || refundRef;
          statusLabel = res.data?.status || "pending";

          await fetchMutation(api.audit.logEvent, {
            potId: pot._id,
            potSlug: pot.slug,
            eventType: "refund_initiated",
            endpoint: "POST /api/v1/refund",
            reference: refundRef,
            status: "success",
            summary: `Refunded NGN ${contrib.paidAmount.toLocaleString()} to ${contrib.roommateName} (tx: ${txRef})`,
            payloadPreview: JSON.stringify(res).slice(0, 400),
          });
        } catch (err) {
          const msg =
            err instanceof NovacApiError ? err.message : "Refund call failed";
          await fetchMutation(api.audit.logEvent, {
            potId: pot._id,
            potSlug: pot.slug,
            eventType: "refund_initiated",
            endpoint: "POST /api/v1/refund",
            reference: txRef,
            status: mode === "live" ? "error" : "pending",
            summary: `Novac Refund API returned: ${msg}`,
          });
          if (mode === "live") {
            throw err;
          }
          statusLabel = "sandbox_refunded";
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

      refundedItems.push({
        roommateName: contrib.roommateName,
        refundReference: refundRef,
        status: statusLabel,
      });
    }

    await fetchMutation(api.pots.finalizePotRefunded, { potId: pot._id });

    return NextResponse.json({
      refunded: true,
      count: refundedItems.length,
      refundedItems,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Refund failed" },
      { status: 500 },
    );
  }
}
