import { NextRequest, NextResponse } from "next/server";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../../../../../convex/_generated/api";
import {
  executePotFulfillment,
  syncPendingFulfillment,
} from "@/lib/fulfillment";
import { isServerConvexConfigured, requireAuthenticatedUser } from "@/lib/auth";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const authResult = await requireAuthenticatedUser(
      "Sign in to your rumi account to manage pot fulfillment.",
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
      return NextResponse.json({ error: "Pot not found." }, { status: 404 });
    }

    const { pot } = record;

    // Pending live fulfillment: any signed-in member can refresh status from Novac
    if (pot.status === "fulfilling" && pot.fulfillment?.status === "pending") {
      const updated = await syncPendingFulfillment(pot.slug);
      return NextResponse.json({
        action: "synced",
        fulfillment: updated,
      });
    }

    // Retrying a failed fulfillment is restricted to the pot organizer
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
            "Only the pot organizer who created this pot can retry fulfillment.",
        },
        { status: 403 },
      );
    }

    if (pot.status !== "failed") {
      return NextResponse.json(
        {
          error: `Pot is currently "${pot.status}" and does not require a retry.`,
        },
        { status: 400 },
      );
    }

    await fetchMutation(api.pots.prepareFulfillmentRetry, { potId: pot._id });

    await fetchMutation(api.audit.logEvent, {
      potId: pot._id,
      potSlug: pot.slug,
      eventType: "fulfillment_retry",
      endpoint: `POST /api/pots/${pot.slug}/retry`,
      status: "pending",
      summary: `Organizer ${authResult.user.fullName} triggered fulfillment retry for ${pot.title}`,
    });

    const fulfillment = await executePotFulfillment(pot.slug);

    return NextResponse.json({
      action: "retried",
      fulfillment,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Could not retry pot fulfillment.",
      },
      { status: 500 },
    );
  }
}
