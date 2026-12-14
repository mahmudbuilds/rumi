import { NextRequest, NextResponse } from "next/server";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../../../../../convex/_generated/api";
import type { Id } from "../../../../../../convex/_generated/dataModel";
import { splitFirstAndLastName } from "@/lib/format";
import {
  NovacApiError,
  generateNovacReference,
  isNovacConfigured,
  novac,
} from "@/lib/novac";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const body = (await request.json()) as {
      contributionId?: string;
    };

    if (!body.contributionId) {
      return NextResponse.json(
        { error: "contributionId is required." },
        { status: 400 },
      );
    }

    const record = await fetchQuery(api.pots.getBySlug, { slug });
    if (!record) {
      return NextResponse.json({ error: "Pot not found." }, { status: 404 });
    }

    const { pot, contributions } = record;
    if (pot.status !== "collecting") {
      return NextResponse.json(
        { error: `This pot is currently ${pot.status} and not accepting payments.` },
        { status: 409 },
      );
    }

    const contribution = contributions.find(
      (c) => c._id === (body.contributionId as Id<"contributions">),
    );
    if (!contribution) {
      return NextResponse.json(
        { error: "Contributor record not found in this pot." },
        { status: 404 },
      );
    }
    if (contribution.status === "paid") {
      return NextResponse.json(
        { error: "This roommate has already paid their share." },
        { status: 409 },
      );
    }

    const { configured } = isNovacConfigured();
    if (!configured) {
      return NextResponse.json(
        {
          error:
            "Novac API keys are not configured yet. Add NOVAC_PUBLIC_KEY and NOVAC_SECRET_KEY to .env.local and restart the dev server.",
          missingKeys: true,
        },
        { status: 503 },
      );
    }

    const transactionReference = generateNovacReference("RUMI");
    const appOrigin =
      process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "") ||
      request.nextUrl.origin;
    const redirectUrl = `${appOrigin}/api/payment/callback`;
    const { firstName, lastName } = splitFirstAndLastName(
      contribution.roommateName,
    );

    // Save pending reference in Convex BEFORE redirecting to Novac
    await fetchMutation(api.pots.markContributionInitiated, {
      contributionId: contribution._id,
      transactionReference,
    });

    const checkout = await novac.initiateCheckout({
      transactionReference,
      amount: contribution.expectedAmount, // Major NGN units (NOT kobo)
      currency: "NGN",
      redirectUrl,
      allowedPaymentOptions: "CARD,PWBT,USSD,OPAY,PALMPAY",
      metaData: {
        potId: pot._id,
        potSlug: pot.slug,
        contributionId: contribution._id,
        roommateName: contribution.roommateName,
      },
      checkoutCustomerData: {
        email: contribution.roommateEmail,
        firstName,
        lastName,
        phoneNumber: contribution.roommatePhone ?? "",
      },
      checkoutCustomizationData: {
        logoUrl: "",
        paymentDescription: `${pot.title} — ${contribution.roommateName}'s share`,
        checkoutModalTitle: "Rumi",
      },
    });

    await fetchMutation(api.audit.logEvent, {
      potId: pot._id,
      potSlug: pot.slug,
      eventType: "checkout_initiated",
      endpoint: "POST /api/v1/initiate",
      reference: checkout.data.transactionReference,
      status: "success",
      summary: `Initiated NGN ${contribution.expectedAmount.toLocaleString()} checkout for ${contribution.roommateName}`,
      payloadPreview: JSON.stringify({
        transactionReference: checkout.data.transactionReference,
        amount: checkout.data.amount,
        options: checkout.data.collectionPaymentOptions,
      }),
    });

    return NextResponse.json({
      transactionReference: checkout.data.transactionReference,
      paymentRedirectUrl: checkout.data.paymentRedirectUrl,
      amount: checkout.data.amount,
    });
  } catch (err) {
    const message =
      err instanceof NovacApiError
        ? `${err.message} (Novac HTTP ${err.httpStatus})`
        : err instanceof Error
          ? err.message
          : "Failed to initiate Novac checkout";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
