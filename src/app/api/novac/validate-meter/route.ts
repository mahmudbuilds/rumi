import { NextRequest, NextResponse } from "next/server";
import { fetchMutation } from "convex/nextjs";
import { api } from "../../../../../convex/_generated/api";
import { NovacApiError, isNovacConfigured, novac } from "@/lib/novac";
import { isServerConvexConfigured, requireAuthenticatedUser } from "@/lib/auth";

async function safeAuditLog(
  payload: Parameters<typeof fetchMutation<typeof api.audit.logEvent>>[1],
) {
  if (!isServerConvexConfigured()) return;
  try {
    await fetchMutation(api.audit.logEvent, payload);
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

    const body = (await req.json()) as {
      serviceId?: string;
      meterNumber?: string;
      providerName?: string;
    };

    const serviceId = body.serviceId?.trim();
    const meterNumber = body.meterNumber?.trim();

    if (!serviceId || !meterNumber || meterNumber.length < 6) {
      return NextResponse.json(
        { error: "Provide a valid Disco provider and meter number (6+ digits)." },
        { status: 400 },
      );
    }

    const { configured, mode } = isNovacConfigured();

    if (configured) {
      try {
        const res = await novac.validateElectricityMeter(serviceId, meterNumber);
        const detail = res.data?.detail;
        if (detail && detail.name) {
          await safeAuditLog({
            eventType: "meter_validated",
            endpoint: "POST /api/v1/BillsPayment/validatemeternumber",
            reference: meterNumber,
            status: "success",
            summary: `Validated meter ${meterNumber} for ${detail.name}`,
            payloadPreview: JSON.stringify(detail).slice(0, 350),
          });

          return NextResponse.json({
            source: "novac_live",
            detail: {
              name: detail.name,
              address: detail.address || "Ile-Ife, Osun State",
              meterNumber: detail.meterNumber || meterNumber,
              minimumAmount: detail.minimumAmount ?? 1000,
            },
          });
        }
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
          status: mode === "live" ? "error" : "pending",
          summary: `Novac meter lookup returned: ${msg}`,
        });

        if (mode === "live") {
          return NextResponse.json({ error: msg }, { status: 400 });
        }
      }
    }

    // Deterministic sandbox preview so students/judges can test meter flow before IP whitelist
    const sandboxDetail = {
      name: `OAU HOSTEL / FLAT METER (${meterNumber.slice(-4)})`,
      address: "Mayfair / Campus Environs, Ile-Ife, Osun State",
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
      { error: err instanceof Error ? err.message : "Failed to validate meter" },
      { status: 500 },
    );
  }
}
