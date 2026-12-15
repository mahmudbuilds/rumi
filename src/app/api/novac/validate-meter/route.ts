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
      "Sign in to your rumi account to validate electricity meters.",
    );
    if (!authResult.ok) {
      return authResult.response;
    }

    const rl = checkRateLimit(
      `validate-meter:${authResult.user.userId}`,
      20,
      60 * 1000,
    );
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many meter validation attempts. Try again shortly." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
      );
    }

    const parsed = await parseJsonObject<{
      serviceId?: string;
      meterNumber?: string;
      providerName?: string;
    }>(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;

    const serviceId = body.serviceId?.trim();
    const meterNumber = body.meterNumber?.trim();

    if (!serviceId || !meterNumber || !/^\d{6,20}$/.test(meterNumber)) {
      return NextResponse.json(
        {
          error:
            "Provide a valid Disco provider and numeric meter number (6–20 digits).",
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

    if (configured) {
      try {
        const res = await novac.validateElectricityMeter(
          serviceId,
          meterNumber,
        );
        const detail = res.data?.detail;
        if (detail && detail.name) {
          await safeAuditLog({
            eventType: "meter_validated",
            endpoint: "POST /api/v1/BillsPayment/validatemeternumber",
            reference: meterNumber,
            status: "success",
            summary: `Validated meter ${meterNumber} for ${detail.name} via Novac Test API`,
            payloadPreview: JSON.stringify(detail).slice(0, 350),
          });

          return NextResponse.json({
            source: "novac_test",
            detail: {
              name: detail.name,
              address: detail.address || "Nigeria",
              meterNumber: detail.meterNumber || meterNumber,
              minimumAmount: detail.minimumAmount ?? 1000,
            },
          });
        }

        await safeAuditLog({
          eventType: "meter_validated",
          endpoint: "POST /api/v1/BillsPayment/validatemeternumber",
          reference: meterNumber,
          status: "pending",
          summary: `Novac Test meter lookup returned no customer detail: ${res.message || "empty response"}`,
        });
      } catch (err) {
        const msg =
          err instanceof NovacApiError
            ? `${err.message} (HTTP ${err.httpStatus})`
            : err instanceof Error
              ? err.message
              : "Meter lookup failed";

        await safeAuditLog({
          eventType: "meter_validated",
          endpoint: "POST /api/v1/BillsPayment/validatemeternumber",
          reference: meterNumber,
          status: "pending",
          summary: `Novac Test meter lookup returned: ${msg}`,
        });
      }
    }

    // Deterministic Novac Test Mode sandbox preview fallback
    const sandboxDetail = {
      name: `TEST METER HOLDER (${meterNumber.slice(-4)})`,
      address: "Nigeria (Test Sandbox)",
      meterNumber,
      minimumAmount: 1000,
    };

    await safeAuditLog({
      eventType: "meter_validated",
      endpoint: "POST /api/v1/BillsPayment/validatemeternumber",
      reference: meterNumber,
      status: "success",
      summary: `Sandbox meter check passed for ${meterNumber} (${body.providerName ?? serviceId})`,
    });

    return NextResponse.json({
      source: "sandbox_fallback",
      detail: sandboxDetail,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to validate meter",
      },
      { status: 500 },
    );
  }
}
