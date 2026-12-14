import { NextRequest, NextResponse } from "next/server";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../../../../../convex/_generated/api";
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
    const record = await fetchQuery(api.pots.getBySlug, { slug });
    if (!record) {
      return NextResponse.json({ error: "Pot not found" }, { status: 404 });
    }

    const { pot } = record;
    if (pot.virtualAccount) {
      return NextResponse.json({ virtualAccount: pot.virtualAccount });
    }

    const { configured } = isNovacConfigured();
    if (!configured) {
      return NextResponse.json(
        {
          error:
            "Add NOVAC_PUBLIC_KEY and NOVAC_SECRET_KEY to .env.local to provision a dedicated Novac Virtual Account.",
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

    await fetchMutation(api.pots.attachVirtualAccount, {
      potId: pot._id,
      virtualAccount,
    });

    await fetchMutation(api.audit.logEvent, {
      potId: pot._id,
      potSlug: pot.slug,
      eventType: "virtual_account_created",
      endpoint: "POST /api/v1/virtual-account",
      reference: virtualAccount.reference,
      status: "success",
      summary: `Provisioned dedicated ${virtualAccount.bankName} account ${virtualAccount.accountNumber}`,
      payloadPreview: JSON.stringify(virtualAccount),
    });

    return NextResponse.json({ virtualAccount });
  } catch (err) {
    const status = err instanceof NovacApiError ? err.httpStatus : 500;
    const message =
      err instanceof Error
        ? err.message
        : "Failed to provision virtual account";
    return NextResponse.json({ error: message }, { status });
  }
}
