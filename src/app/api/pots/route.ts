import { NextRequest, NextResponse } from "next/server";
import { fetchMutation } from "convex/nextjs";
import { api } from "../../../../convex/_generated/api";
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

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as CreatePotRequestBody;

    if (!body.title?.trim() || !body.creatorName?.trim() || !body.creatorEmail?.trim()) {
      return NextResponse.json(
        { error: "Title, creator name, and email are required." },
        { status: 400 },
      );
    }
    if (!body.targetAmount || body.targetAmount < 100) {
      return NextResponse.json(
        { error: "Target amount must be at least NGN 100." },
        { status: 400 },
      );
    }
    if (!Array.isArray(body.roommates) || body.roommates.length < 1) {
      return NextResponse.json(
        { error: "Add at least one roommate to the pot." },
        { status: 400 },
      );
    }

    const slug = generatePotSlug(body.title);

    const created = await fetchMutation(api.pots.createPot, {
      slug,
      title: body.title.trim(),
      hostelOrArea: body.hostelOrArea?.trim() || "OAU Campus, Ile-Ife",
      category: body.category,
      creatorName: body.creatorName.trim(),
      creatorEmail: body.creatorEmail.trim(),
      targetAmount: Math.round(body.targetAmount),
      splitMode: body.splitMode ?? "equal",
      electricityDetails: body.electricityDetails,
      dataDetails: body.dataDetails,
      payoutDetails: body.payoutDetails,
      roommates: body.roommates.map((r) => ({
        name: r.name.trim(),
        email: r.email.trim(),
        phone: r.phone?.trim() || undefined,
        expectedAmount: Math.max(1, Math.round(r.expectedAmount)),
      })),
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not create pot" },
      { status: 500 },
    );
  }
}
