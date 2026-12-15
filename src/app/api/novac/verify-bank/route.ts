import { NextRequest, NextResponse } from "next/server";
import { fetchMutation } from "convex/nextjs";
import { api } from "../../../../../convex/_generated/api";
import { createConvexServerToken } from "@/lib/convex-server";
import { NovacApiError, isNovacConfigured, novac } from "@/lib/novac";
import {
  isServerConvexConfigured,
  parseJsonObject,
  requireAuthenticatedUser,
} from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";

async function safeAuditLog(
  payload: Omit<
    Parameters<typeof fetchMutation<typeof api.audit.logEvent>>[1],
    "serverToken"
  >,
) {
  if (!isServerConvexConfigured()) return;
  try {
    await fetchMutation(api.audit.logEvent, {
      ...payload,
      serverToken: createConvexServerToken(),
    });
  } catch {
    // Non-blocking audit write
  }
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuthenticatedUser(
      "Sign in to your rumi account to verify recipient bank accounts.",
    );
    if (!authResult.ok) {
      return authResult.response;
    }

    const rl = checkRateLimit(
      `verify-bank:${authResult.user.userId}`,
      20,
      60 * 1000,
    );
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many bank verification attempts. Try again shortly." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
      );
    }

    const parsed = await parseJsonObject<{
      bankCode?: string;
      accountNumber?: string;
      bankName?: string;
    }>(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;

    const bankCode = body.bankCode?.trim();
    const accountNumber = body.accountNumber?.trim();

    if (!bankCode || !accountNumber || !/^\d{10}$/.test(accountNumber)) {
      return NextResponse.json(
        { error: "Enter a valid 10-digit Nigerian NUBAN account number." },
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

    if (configured) {
      try {
        const res = await novac.verifyBankAccount(
          bankCode,
          accountNumber,
          "NGN",
        );
        if (res.success && res.data) {
          await safeAuditLog({
            eventType: "bank_verified",
            endpoint: "POST /api/v1/banks/account/verify",
            reference: accountNumber,
            status: "success",
            summary: `Verified account ${accountNumber} (${body.bankName ?? bankCode}): ${res.data}`,
          });

          return NextResponse.json({
            source: "novac_test",
            accountName: res.data,
          });
        }

        await safeAuditLog({
          eventType: "bank_verified",
          endpoint: "POST /api/v1/banks/account/verify",
          reference: accountNumber,
          status: "pending",
          summary: `Novac Test bank verify returned unsuccessful response: ${res.message || "no account name"}`,
        });
      } catch (err) {
        const msg =
          err instanceof NovacApiError
            ? `${err.message} (HTTP ${err.httpStatus})`
            : err instanceof Error
              ? err.message
              : "Account verification failed";

        await safeAuditLog({
          eventType: "bank_verified",
          endpoint: "POST /api/v1/banks/account/verify",
          reference: accountNumber,
          status: "pending",
          summary: `Novac Test bank verify returned: ${msg}`,
        });
      }
    }

    const fallbackName = `TEST RECIPIENT (${accountNumber.slice(-4)})`;
    await safeAuditLog({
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
      {
        error:
          err instanceof Error ? err.message : "Bank verification failed",
      },
      { status: 500 },
    );
  }
}
