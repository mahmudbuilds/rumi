import { NextRequest, NextResponse } from "next/server";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../../../../../convex/_generated/api";
import type { Id } from "../../../../../../convex/_generated/dataModel";
import { createConvexServerToken } from "@/lib/convex-server";
import {
  isServerConvexConfigured,
  parseJsonObject,
  requireAuthenticatedUser,
} from "@/lib/auth";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const authResult = await requireAuthenticatedUser(
      "Sign in or create a rumi account to claim a share slot.",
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
    const parsed = await parseJsonObject<{
      contributionId?: string;
      action?: "claim" | "release";
    }>(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;

    if (!body.contributionId) {
      return NextResponse.json(
        { error: "Missing contributionId." },
        { status: 400 },
      );
    }

    const record = await fetchQuery(api.pots.getBySlugServer, {
      serverToken: createConvexServerToken(),
      slug,
    });
    if (!record) {
      return NextResponse.json({ error: "Pot not found." }, { status: 404 });
    }

    const slotIndex = record.contributions.findIndex(
      (c) => c._id === (body.contributionId as Id<"contributions">),
    );
    if (slotIndex === -1) {
      return NextResponse.json(
        { error: "Share slot not found on this pot." },
        { status: 404 },
      );
    }

    const contribution = record.contributions[slotIndex];

    if (body.action === "release") {
      await fetchMutation(api.pots.releaseContributionSlot, {
        serverToken: createConvexServerToken(),
        contributionId: contribution._id,
        userId: authResult.user.userId,
        userEmail: authResult.user.email,
        fallbackLabel: `Open Share #${slotIndex + 1}`,
      });
      return NextResponse.json({ released: true });
    }

    await fetchMutation(api.pots.claimContributionSlot, {
      serverToken: createConvexServerToken(),
      contributionId: contribution._id,
      userId: authResult.user.userId,
      userName: authResult.user.fullName,
      userEmail: authResult.user.email,
    });

    return NextResponse.json({ claimed: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not update share slot.";
    const status = message.toLowerCase().includes("already been claimed")
      ? 409
      : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
