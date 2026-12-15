import { NextRequest, NextResponse } from "next/server";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../../../../../convex/_generated/api";
import type { Id } from "../../../../../../convex/_generated/dataModel";
import { createConvexServerToken } from "@/lib/convex-server";
import {
  NovacApiError,
  generateNovacReference,
  isNovacConfigured,
  novac,
} from "@/lib/novac";
import { splitFirstAndLastName } from "@/lib/format";
import {
  isServerConvexConfigured,
  parseJsonObject,
  requireAuthenticatedUser,
} from "@/lib/auth";
import { resolveAppOrigin } from "@/lib/payment-verification";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const authResult = await requireAuthenticatedUser(
      "Create or sign in to a rumi account before contributing to a pot.",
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
    const parsed = await parseJsonObject<{ contributionId?: string }>(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;

    if (!body.contributionId) {
      return NextResponse.json(
        { error: "Missing contributionId" },
        { status: 400 },
      );
    }

    const record = await fetchQuery(api.pots.getBySlugServer, {
      serverToken: createConvexServerToken(),
      slug,
    });
    if (!record) {
      return NextResponse.json({ error: "Pot not found" }, { status: 404 });
    }

    const { pot, contributions } = record;
    if (pot.archivedAt !== undefined) {
      return NextResponse.json(
        { error: "This pot is archived and cannot accept payments." },
        { status: 400 },
      );
    }
    if (pot.status !== "collecting") {
      return NextResponse.json(
        {
          error: `Pot is currently ${pot.status} and cannot accept payments.`,
        },
        { status: 400 },
      );
    }

    const contribution = contributions.find(
      (c) => c._id === (body.contributionId as Id<"contributions">),
    );
    if (!contribution) {
      return NextResponse.json(
        { error: "Roommate contribution not found" },
        { status: 404 },
      );
    }

    if (contribution.status === "paid") {
      return NextResponse.json(
        { error: "This share has already been paid." },
        { status: 400 },
      );
    }

    const normalizedUserEmail = authResult.user.email.trim().toLowerCase();
    const isOpenSlot =
      contribution.isOpenSlot === true ||
      (!contribution.claimedByUserId && !contribution.roommateEmail);
    const isOrganizer =
      (pot.creatorUserId && pot.creatorUserId === authResult.user.userId) ||
      (Boolean(normalizedUserEmail) &&
        pot.creatorEmail.toLowerCase() === normalizedUserEmail);
    const isSlotOwner =
      contribution.claimedByUserId === authResult.user.userId ||
      (Boolean(normalizedUserEmail) &&
        contribution.roommateEmail?.toLowerCase() === normalizedUserEmail);

    if (!isOpenSlot && !isSlotOwner && !isOrganizer) {
      return NextResponse.json(
        {
          error:
            "This share slot is already claimed by another roommate. Pick an open share slot instead.",
        },
        { status: 409 },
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
    if (!configured) {
      return NextResponse.json(
        {
          error:
            "Novac Test Keys are not configured yet. Add NOVAC_PUBLIC_KEY (nc_testpk_...) and NOVAC_SECRET_KEY (nc_testsk_...) to .env.local to launch Novac Test Checkout.",
          needsKeys: true,
        },
        { status: 503 },
      );
    }

    // Reserve open slot atomically BEFORE launching external Novac Checkout
    if (isOpenSlot) {
      try {
        await fetchMutation(api.pots.claimContributionSlot, {
          serverToken: createConvexServerToken(),
          contributionId: contribution._id,
          userId: authResult.user.userId,
          userName: authResult.user.fullName,
          userEmail: authResult.user.email,
        });
      } catch (claimErr) {
        const msg =
          claimErr instanceof Error
            ? claimErr.message
            : "Could not reserve this share slot.";
        return NextResponse.json(
          { error: msg },
          { status: msg.toLowerCase().includes("claimed") ? 409 : 400 },
        );
      }
    }

    const payerDisplayName = isOpenSlot
      ? authResult.user.fullName
      : contribution.roommateName;
    const transactionReference = generateNovacReference("RUMI");
    const appOrigin = resolveAppOrigin(req);
    const redirectUrl = `${appOrigin}/api/payment/callback/${encodeURIComponent(transactionReference)}`;
    const { firstName, lastName } = splitFirstAndLastName(payerDisplayName);

    const checkout = await novac.initiateCheckout({
      transactionReference,
      amount: contribution.expectedAmount,
      currency: "NGN",
      redirectUrl,
      allowedPaymentOptions: "CARD,PWBT,USSD,OPAY,PALMPAY",
      metaData: {
        potSlug: pot.slug,
        potId: pot._id,
        contributionId: contribution._id,
        roommateName: payerDisplayName,
        authenticatedUserId: authResult.user.userId,
        authenticatedEmail: authResult.user.email,
      },
      checkoutCustomerData: {
        email:
          authResult.user.email ||
          contribution.roommateEmail ||
          "member@rumi.app",
        firstName,
        lastName,
        phoneNumber: contribution.roommatePhone || "+2348000000000",
      },
      checkoutCustomizationData: {
        logoUrl: "",
        paymentDescription: `${pot.title} (${payerDisplayName})`,
        checkoutModalTitle: "Rumi — Roommate Share",
      },
    });

    if (!checkout.status || !checkout.data?.paymentRedirectUrl) {
      throw new NovacApiError(
        checkout.message || "Novac did not return a checkout URL",
        502,
        checkout,
      );
    }

    const finalRef = checkout.data.transactionReference || transactionReference;

    await fetchMutation(api.pots.markContributionInitiated, {
      serverToken: createConvexServerToken(),
      contributionId: contribution._id,
      transactionReference: finalRef,
      claimerUserId: authResult.user.userId,
      claimerName: authResult.user.fullName,
      claimerEmail: authResult.user.email,
    });

    await fetchMutation(api.audit.logEvent, {
      serverToken: createConvexServerToken(),
      potId: pot._id,
      potSlug: pot.slug,
      eventType: "checkout_initiated",
      endpoint: "POST /api/v1/initiate",
      reference: finalRef,
      status: "pending",
      summary: `Initiated NGN ${contribution.expectedAmount.toLocaleString()} Novac Test checkout for ${payerDisplayName}`,
      payloadPreview: JSON.stringify({
        amount: checkout.data.amount,
        options: checkout.data.collectionPaymentOptions,
        redirectUrl,
        authenticatedUserId: authResult.user.userId,
      }),
    });

    return NextResponse.json({
      transactionReference: finalRef,
      paymentRedirectUrl: checkout.data.paymentRedirectUrl,
    });
  } catch (err) {
    const status = err instanceof NovacApiError ? err.httpStatus : 500;
    const message =
      err instanceof Error ? err.message : "Failed to initiate Novac checkout";
    return NextResponse.json({ error: message }, { status });
  }
}
