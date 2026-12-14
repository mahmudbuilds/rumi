import { NextRequest, NextResponse } from "next/server";
import { fetchMutation } from "convex/nextjs";
import { api } from "../../../../../convex/_generated/api";
import { NovacApiError, isNovacConfigured, novac } from "@/lib/novac";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      bankCode?: string;
      accountNumber?: string;
    };
    const bankCode = body.bankCode?.trim() ?? "";
    const accountNumber = body.accountNumber?.replace(/\D/g, "") ?? "";

    if (!bankCode || accountNumber.length !== 10) {
      return NextResponse.json(
        { error: "Select a bank and enter a valid 10-digit NUBAN account number." },
        { status: 400 },
      );
    }

    const { configured, mode } = isNovacConfigured();

    if (configured) {
      try {
        const res = await novac.verifyBankAccount(bankCode, accountNumber, "NGN");
        if (res.success && res.data) {
          await fetchMutation(api.audit.logEvent, {
            eventType: "bank_verified",
            endpoint: "POST /api/v1/banks/account/verify",
            reference: `${bankCode}-${accountNumber}`,
            status: "success",
            summary: `Verified bank account ${accountNumber} -> ${res.data}`,
          });

          return NextResponse.json({
            verified: true,
            source: "novac_live",
            accountName: res.data,
          });
        }
      } catch (err) {
        const msg =
          err instanceof NovacApiError ? err.message : "Account verification failed";
        await fetchMutation(api.audit.logEvent, {
          eventType: "bank_verified",
          endpoint: "POST /api/v1/banks/account/verify",
          reference: `${bankCode}-${accountNumber}`,
          status: mode === "live" ? "error" : "pending",
          summary: `Novac bank verify returned: ${msg}`,
        });

        if (mode === "live") {
          return NextResponse.json({ error: msg }, { status: 422 });
        }
      }
    }

    return NextResponse.json({
      verified: true,
      source: "sandbox_preview",
      accountName: "ALHAJI BABATUNDE PROPERTY MGT",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Bank lookup failed" },
      { status: 500 },
    );
  }
}
