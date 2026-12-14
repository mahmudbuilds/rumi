import { NextRequest, NextResponse } from "next/server";
import { fetchMutation } from "convex/nextjs";
import { api } from "../../../../../convex/_generated/api";
import { NovacApiError, isNovacConfigured, novac } from "@/lib/novac";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      bankCode?: string;
      accountNumber?: string;
      bankName?: string;
    };

    const bankCode = body.bankCode?.trim();
    const accountNumber = body.accountNumber?.trim();

    if (!bankCode || !accountNumber || !/^\d{10}$/.test(accountNumber)) {
      return NextResponse.json(
        { error: "Enter a valid 10-digit Nigerian NUBAN account number." },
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
            reference: accountNumber,
            status: "success",
            summary: `Verified account ${accountNumber} (${body.bankName ?? bankCode}): ${res.data}`,
          });

          return NextResponse.json({
            source: "novac_live",
            accountName: res.data,
          });
        }
      } catch (err) {
        const msg =
          err instanceof NovacApiError
            ? `${err.message} (HTTP ${err.httpStatus})`
            : err instanceof Error
              ? err.message
              : "Account verification failed";

        await fetchMutation(api.audit.logEvent, {
          eventType: "bank_verified",
          endpoint: "POST /api/v1/banks/account/verify",
          reference: accountNumber,
          status: mode === "live" ? "error" : "pending",
          summary: `Novac bank verify returned: ${msg}`,
        });

        if (mode === "live") {
          return NextResponse.json({ error: msg }, { status: 400 });
        }
      }
    }

    const fallbackName = `VERIFIED RECIPIENT (${accountNumber.slice(-4)})`;
    await fetchMutation(api.audit.logEvent, {
      eventType: "bank_verified",
      endpoint: "POST /api/v1/banks/account/verify",
      reference: accountNumber,
      status: "success",
      summary: `Sandbox bank verify resolved ${accountNumber} (${body.bankName ?? bankCode})`,
    });

    return NextResponse.json({
      source: "sandbox_fallback",
      accountName: fallbackName,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Bank verification failed" },
      { status: 500 },
    );
  }
}
