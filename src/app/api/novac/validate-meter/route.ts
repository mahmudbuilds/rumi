import { NextRequest, NextResponse } from "next/server";
import { fetchMutation } from "convex/nextjs";
import { api } from "../../../../../convex/_generated/api";
import { NovacApiError, isNovacConfigured, novac } from "@/lib/novac";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      serviceId?: string;
      meterNumber?: string;
    };
    const serviceId = body.serviceId?.trim() ?? "";
    const meterNumber = body.meterNumber?.replace(/\s+/g, "") ?? "";

    if (!serviceId || meterNumber.length < 6) {
      return NextResponse.json(
        { error: "Select a Disco provider and enter a valid meter number." },
        { status: 400 },
      );
    }

    const { configured, mode } = isNovacConfigured();

    if (configured) {
      try {
        const res = await novac.validateElectricityMeter(serviceId, meterNumber);
        const detail = res.data?.detail;

        if (detail?.name) {
          await fetchMutation(api.audit.logEvent, {
            eventType: "meter_validated",
            endpoint: "POST /api/v1/BillsPayment/validatemeternumber",
            reference: meterNumber,
            status: "success",
            summary: `Validated meter ${meterNumber} (${detail.name}) via Novac Bills API`,
            payloadPreview: JSON.stringify(detail).slice(0, 400),
          });

          return NextResponse.json({
            verified: true,
            source: "novac_live",
            detail: {
              name: detail.name,
              address: detail.address ?? "Ile-Ife, Osun State",
              meterNumber: detail.meterNumber ?? meterNumber,
              minimumAmount: Number(detail.minimumAmount ?? 1000),
            },
          });
        }
      } catch (err) {
        const msg =
          err instanceof NovacApiError ? err.message : "Meter validation failed";
        await fetchMutation(api.audit.logEvent, {
          eventType: "meter_validated",
          endpoint: "POST /api/v1/BillsPayment/validatemeternumber",
          reference: meterNumber,
          status: mode === "live" ? "error" : "pending",
          summary: `Novac meter check returned: ${msg}`,
        });

        if (mode === "live") {
          return NextResponse.json({ error: msg }, { status: 422 });
        }
      }
    }

    // Sandbox preview fallback when keys are unconfigured or sandbox Bills IP isn't whitelisted
    const previewDetail = {
      name: "OAU STUDENT RESIDENCE METER",
      address: "Mayfair / Campus Gate Corridor, Ile-Ife",
      meterNumber,
      minimumAmount: 1000,
    };

    await fetchMutation(api.audit.logEvent, {
      eventType: "meter_validated",
      endpoint: "POST /api/v1/BillsPayment/validatemeternumber",
      reference: meterNumber,
      status: "pending",
      summary: `Sandbox preview validated meter ${meterNumber} (add/whitelist Novac secret key for live Disco lookup)`,
    });

    return NextResponse.json({
      verified: true,
      source: "sandbox_preview",
      detail: previewDetail,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Validation failed" },
      { status: 500 },
    );
  }
}
