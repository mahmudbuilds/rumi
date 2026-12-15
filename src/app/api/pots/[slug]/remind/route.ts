import { NextRequest, NextResponse } from "next/server";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../../../../../convex/_generated/api";
import type { Id } from "../../../../../../convex/_generated/dataModel";
import { createConvexServerToken } from "@/lib/convex-server";
import { formatNgn } from "@/lib/format";
import {
  isServerConvexConfigured,
  parseJsonObject,
  requireAuthenticatedUser,
} from "@/lib/auth";
import { resolveAppOrigin } from "@/lib/payment-verification";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const authResult = await requireAuthenticatedUser(
      "Sign in to send payment reminders.",
    );
    if (!authResult.ok) return authResult.response;

    if (!isServerConvexConfigured()) {
      return NextResponse.json(
        { error: "Database is not configured for this deployment." },
        { status: 503 },
      );
    }

    const rl = checkRateLimit(
      `remind:${authResult.user.userId}`,
      10,
      5 * 60 * 1000,
    );
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many reminders sent. Please wait a few minutes." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
      );
    }

    const { slug } = await context.params;
    const record = await fetchQuery(api.pots.getBySlugServer, {
      serverToken: createConvexServerToken(),
      slug,
    });
    if (!record) {
      return NextResponse.json({ error: "Pot not found." }, { status: 404 });
    }

    const { pot, contributions } = record;
    if (pot.archivedAt !== undefined || pot.status !== "collecting") {
      return NextResponse.json(
        { error: "Reminders can only be sent while a pot is active and collecting." },
        { status: 400 },
      );
    }

    const normalizedUserEmail = authResult.user.email.trim().toLowerCase();
    const isOrganizer =
      (Boolean(pot.creatorUserId) &&
        pot.creatorUserId === authResult.user.userId) ||
      (Boolean(normalizedUserEmail) &&
        pot.creatorEmail.toLowerCase() === normalizedUserEmail);
    const isParticipant = contributions.some(
      (c) =>
        c.claimedByUserId === authResult.user.userId ||
        (Boolean(normalizedUserEmail) &&
          c.roommateEmail?.toLowerCase() === normalizedUserEmail),
    );

    if (!isOrganizer && !isParticipant) {
      return NextResponse.json(
        {
          error: "Only the pot organizer or a participant can send reminders.",
        },
        { status: 403 },
      );
    }

    const parsed = await parseJsonObject<{
      contributionId?: string;
      remindAll?: boolean;
      channel?: "in_app" | "whatsapp" | "copy";
      customMessage?: string;
    }>(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;

    const unpaid = contributions.filter(
      (c) => c.status !== "paid" && c.status !== "refunded",
    );

    if (unpaid.length === 0) {
      return NextResponse.json(
        { error: "Everyone has already cleared their share." },
        { status: 400 },
      );
    }

    const targets = body.remindAll
      ? unpaid
      : unpaid.filter(
          (c) => c._id === (body.contributionId as Id<"contributions">),
        );

    if (targets.length === 0) {
      return NextResponse.json(
        { error: "Selected share is already paid or not found." },
        { status: 400 },
      );
    }

    const channel =
      body.channel === "whatsapp" || body.channel === "copy"
        ? body.channel
        : "in_app";

    const appOrigin = resolveAppOrigin(req);
    const potUrl = `${appOrigin}/pot/${pot.slug}`;

    const defaultMessage =
      targets.length === 1
        ? `Hi ${targets[0].roommateName}, friendly reminder to clear your ${formatNgn(targets[0].expectedAmount)} share for "${pot.title}" on rumi so we can settle it right away: ${potUrl}`
        : `Friendly reminder for "${pot.title}" (${formatNgn(pot.collectedAmount)} / ${formatNgn(pot.targetAmount)} funded). Outstanding shares: ${targets
            .map((t) => `${t.roommateName} (${formatNgn(t.expectedAmount)})`)
            .join(", ")}. Pay via Novac here: ${potUrl}`;

    const finalMessage = (body.customMessage?.trim() || defaultMessage).slice(
      0,
      500,
    );

    const result = await fetchMutation(api.pots.recordPaymentReminder, {
      serverToken: createConvexServerToken(),
      potId: pot._id,
      contributionIds: targets.map((t) => t._id),
      sentByUserId: authResult.user.userId,
      sentByName: authResult.user.fullName,
      channel,
      message: finalMessage,
    });

    await fetchMutation(api.audit.logEvent, {
      serverToken: createConvexServerToken(),
      potId: pot._id,
      potSlug: pot.slug,
      eventType: "payment_reminder_sent",
      endpoint: `POST /api/pots/${pot.slug}/remind`,
      status: "success",
      summary: `${authResult.user.fullName} sent a ${channel === "whatsapp" ? "WhatsApp" : channel === "copy" ? "copied" : "in-app"} reminder to ${result.remindedNames.join(", ")}`,
      payloadPreview: finalMessage.slice(0, 300),
    });

    const singlePhone =
      targets.length === 1 && targets[0].roommatePhone
        ? targets[0].roommatePhone.replace(/\D/g, "").replace(/^0/, "234")
        : "";
    const whatsappUrl = singlePhone
      ? `https://wa.me/${singlePhone}?text=${encodeURIComponent(finalMessage)}`
      : `https://wa.me/?text=${encodeURIComponent(finalMessage)}`;

    return NextResponse.json({
      remindedCount: result.remindedCount,
      remindedNames: result.remindedNames,
      message: finalMessage,
      whatsappUrl,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to send reminder.";
    const status = message.toLowerCase().includes("within the last minute")
      ? 429
      : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
