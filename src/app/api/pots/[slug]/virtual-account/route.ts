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
import { splitFirstAndLastName } from "@/lib/format";
import { isServerConvexConfigured, requireAuthenticatedUser } from "@/lib/auth";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const authResult = await requireAuthenticatedUser(
      "Create or sign in to a rumi account before provisioning a pot transfer account.",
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

    const { pot, contributions } = record;
    const normalizedEmail = authResult.user.email.trim().toLowerCase();
    const isOrganizer =
      (Boolean(pot.creatorUserId) &&
        pot.creatorUserId === authResult.user.userId) ||
      (Boolean(normalizedEmail) &&
        pot.creatorEmail.toLowerCase() === normalizedEmail);
    const isParticipant = contributions.some(
      (c) =>
        c.claimedByUserId === authResult.user.userId ||
        (Boolean(normalizedEmail) &&
          c.roommateEmail?.toLowerCase() === normalizedEmail),
    );

    if (!isOrganizer && !isParticipant) {
      return NextResponse.json(
        {
          error:
            "Only the pot organizer or a claimed participant can provision a transfer account.",
        },
        { status: 403 },
      );
    }

    if (pot.virtualAccount) {
      return NextResponse.json({ virtualAccount: pot.virtualAccount });
    }

    if (pot.archivedAt !== undefined || pot.status !== "collecting") {
      return NextResponse.json(
        {
          error:
            "Dedicated bank accounts can only be provisioned for active collecting pots.",
        },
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
    if (!configured) {
      return NextResponse.json(
        {
          error:
            "Add NOVAC_PUBLIC_KEY (nc_testpk_...) and NOVAC_SECRET_KEY (nc_testsk_...) to .env.local to provision a dedicated Novac Test Virtual Account.",
        },
        { status: 503 },
      );
    }

    const banksRes = await novac.getVirtualAccountBanks("NGN");
    const firstBank = banksRes.data?.[0];
    if (!firstBank?.bankCode) {
      return NextResponse.json(
        { error: "No NGN Virtual Account bank available on this Novac account." },
        { status: 502 },
      );
    }

    const { firstName, lastName } = splitFirstAndLastName(pot.creatorName);
    const reference = generateNovacReference("VA");

    const vaRes = await novac.createVirtualAccount({
      reference,
      amount: 0,
      accountType: "reserved",
      accountName: `Rumi ${pot.title}`.slice(0, 40),
      bankCode: firstBank.bankCode,
      firstName,
      lastName,
      customerEmail: pot.creatorEmail,
    });

    if (!vaRes.status || !vaRes.data?.accountNumber) {
      throw new NovacApiError(
        vaRes.message || "Virtual account creation failed",
        502,
        vaRes,
      );
    }

    const virtualAccount = {
      reference: vaRes.data.reference || reference,
      accountNumber: vaRes.data.accountNumber,
      accountName: vaRes.data.accountName,
      bankCode: vaRes.data.bankCode || firstBank.bankCode,
      bankName: vaRes.data.bankName || firstBank.bankName,
      accountType: vaRes.data.accountType || "reserved",
    };

    const attached = await fetchMutation(api.pots.attachVirtualAccount, {
      serverToken: createConvexServerToken(),
      potId: pot._id,
      virtualAccount,
    });

    await fetchMutation(api.audit.logEvent, {
      serverToken: createConvexServerToken(),
      potId: pot._id,
      potSlug: pot.slug,
      eventType: "virtual_account_created",
      endpoint: "POST /api/v1/virtual-account",
      reference: attached.reference,
      status: "success",
      summary: `Provisioned dedicated ${attached.bankName} account ${attached.accountNumber}`,
      payloadPreview: JSON.stringify(attached),
    });

    return NextResponse.json({ virtualAccount: attached });
  } catch (err) {
    const status = err instanceof NovacApiError ? err.httpStatus : 500;
    const message =
      err instanceof Error
        ? err.message
        : "Failed to provision virtual account";
    return NextResponse.json({ error: message }, { status });
  }
}
