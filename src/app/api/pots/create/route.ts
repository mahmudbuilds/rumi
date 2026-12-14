import { NextRequest, NextResponse } from "next/server";
import { fetchMutation } from "convex/nextjs";
import { api } from "../../../../../convex/_generated/api";
import { generatePotSlug } from "@/lib/format";

interface CreatePotRequestBody {
  title: string;
  hostelOrArea: string;
  category: "electricity" | "data" | "payout";
  creatorName: string;
  creatorEmail: string;
  targetAmount: number;
  splitMode: "equal" | "custom";
  electricityDetails?: {
    serviceId: string;
    providerName: string;
    meterNumber: string;
    meterType: "prepaid" | "postpaid";
    customerName: string;
    customerAddress: string;
    minimumAmount: number;
  };
  dataDetails?: {
    serviceId: string;
    providerName: string;
    productId: string;
    planName: string;
    phoneNumber: string;
  };
  payoutDetails?: {
    bankCode: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
    narration: string;
  };
  roommates: Array<{
    name: string;
    email: string;
    phone?: string;
    expectedAmount: number;
  }>;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as CreatePotRequestBody;

    if (!body.title?.trim() || !body.hostelOrArea?.trim()) {
      return NextResponse.json(
        { error: "Pot title and hostel/area are required." },
        { status: 400 },
      );
    }

    if (!body.creatorName?.trim() || !body.creatorEmail?.trim()) {
      return NextResponse.json(
        { error: "Creator name and email are required." },
        { status: 400 },
      );
    }

    if (!Array.isArray(body.roommates) || body.roommates.length < 1) {
      return NextResponse.json(
        { error: "Add at least one roommate contributor." },
        { status: 400 },
      );
    }

    const targetAmount = Math.round(Number(body.targetAmount));
    if (!Number.isFinite(targetAmount) || targetAmount < 100) {
      return NextResponse.json(
        { error: "Target amount must be at least NGN 100." },
        { status: 400 },
      );
    }

    const sanitizedRoommates = body.roommates.map((r) => ({
      name: r.name.trim(),
      email: r.email.trim().toLowerCase(),
      phone: r.phone?.trim() || undefined,
      expectedAmount: Math.max(1, Math.round(Number(r.expectedAmount))),
    }));

    const slug = generatePotSlug(body.title);

    const created = await fetchMutation(api.pots.createPot, {
      slug,
      title: body.title.trim(),
      hostelOrArea: body.hostelOrArea.trim(),
      category: body.category,
      creatorName: body.creatorName.trim(),
      creatorEmail: body.creatorEmail.trim().toLowerCase(),
      targetAmount,
      splitMode: body.splitMode,
      electricityDetails:
        body.category === "electricity" ? body.electricityDetails : undefined,
      dataDetails: body.category === "data" ? body.dataDetails : undefined,
      payoutDetails:
        body.category === "payout" ? body.payoutDetails : undefined,
      roommates: sanitizedRoommates,
    });

    return NextResponse.json({
      potId: created.potId,
      slug: created.slug,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create pot" },
      { status: 500 },
    );
  }
}
