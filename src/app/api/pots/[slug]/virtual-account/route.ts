import { NextRequest, NextResponse } from "next/server";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../../../../../convex/_generated/api";
import { splitFirstAndLastName } from "@/lib/format";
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
    if (pot.virtualAccount) {
      return NextResponse.json({ virtualAccount: pot.virtualAccount });
    }

    const { configured } = isNovacConfigured();
    if (!configured) {
      return NextResponse.json(
        {
          error:
            "Add NOVAC_PUBLIC_KEY and NOVAC_SECRET_KEY to .env.local to generate a dedicated Novac Virtual Account.",
        },
        { status: 503 },
      );
    }

    const banksRes = await novac.getVirtualAccountBanks("NGN");
    const bank = banksRes.data?.[0];
    if (!bank) {
      return NextResponse.json(
        { error: "No NGN Virtual Account banks returned by Novac." },
        { status: 502 },
      );
    }

    const { firstName, lastName } = splitFirstAndLastName(pot.creatorName);
    const ref = generateNovacReference("RUMIVA");

    const vaRes = await novac.createVirtualAccount({
      reference: ref,
      amount: 0,
      accountType: "reserved",
      accountName: `Rumi - ${pot.title}`.slice(0, 48),
      bankCode: bank.bankCode,
      firstName,
      lastName,
      customerEmail: pot.creatorEmail,
      expiryInMinutes: 60,
    });

    const virtualAccount = {
      reference: vaRes.data.reference || ref,
      accountNumber: vaRes.data.accountNumber,
      accountName: vaRes.data.accountName,
      bankCode: vaRes.data.bankCode || bank.bankCode,
      bankName: vaRes.data.bankName || bank.bankName,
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
      summary: `Generated dedicated ${virtualAccount.bankName} account ${virtualAccount.accountNumber}`,
      payloadPreview: JSON.stringify(virtualAccount),
    });

    return NextResponse.json({ virtualAccount });
  } catch (err) {
    const message =
      err instanceof NovacApiError
        ? `${err.message} (HTTP ${err.httpStatus})`
        : err instanceof Error
          ? err.message
          : "Virtual account creation failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
