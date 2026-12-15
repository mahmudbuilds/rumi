import { NextRequest, NextResponse } from "next/server";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
import { generatePotSlug } from "@/lib/format";
import { isServerConvexConfigured, requireAuthenticatedUser } from "@/lib/auth";

interface CreatePotRequestBody {
  title: string;
  hostelOrArea?: string;
  householdSlug?: string;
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
    name?: string;
    email?: string;
    phone?: string;
    claimedByUserId?: string;
    isOpenSlot?: boolean;
    expectedAmount: number;
  }>;
}

const VALID_CATEGORIES = new Set(["electricity", "data", "payout"]);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuthenticatedUser(
      "Sign in or create a rumi account to launch a pot.",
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

    const body = (await req.json()) as CreatePotRequestBody;

    if (!VALID_CATEGORIES.has(body.category)) {
      return NextResponse.json(
        { error: "Invalid pot category." },
        { status: 400 },
      );
    }

    if (body.splitMode !== "equal" && body.splitMode !== "custom") {
      return NextResponse.json(
        { error: "Invalid split mode." },
        { status: 400 },
      );
    }

    if (!body.title?.trim()) {
      return NextResponse.json(
        { error: "Pot title is required." },
        { status: 400 },
      );
    }

    if (
      !Array.isArray(body.roommates) ||
      body.roommates.length < 1 ||
      body.roommates.length > 25
    ) {
      return NextResponse.json(
        { error: "Add between 1 and 25 roommate shares." },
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

    if (body.category === "electricity" && !body.electricityDetails?.meterNumber) {
      return NextResponse.json(
        { error: "Validate the electricity meter before creating this pot." },
        { status: 400 },
      );
    }
    if (body.category === "data" && !body.dataDetails?.productId) {
      return NextResponse.json(
        { error: "Select a data plan before creating this pot." },
        { status: 400 },
      );
    }
    if (body.category === "payout" && !body.payoutDetails?.accountNumber) {
      return NextResponse.json(
        { error: "Verify the recipient bank account before creating this pot." },
        { status: 400 },
      );
    }

    const creatorEmail =
      authResult.user.email || body.creatorEmail?.trim().toLowerCase() || "";
    const creatorName =
      body.creatorName?.trim() || authResult.user.fullName;

    if (!creatorName || !EMAIL_REGEX.test(creatorEmail)) {
      return NextResponse.json(
        { error: "Creator name and valid email are required." },
        { status: 400 },
      );
    }

    const sanitizedRoommates = body.roommates.map((r, idx) => {
      const isOrganizerSlot = idx === 0;
      const trimmedEmail = r.email?.trim().toLowerCase() || "";
      const trimmedName = r.name?.trim() || "";
      const expectedAmount = Math.round(Number(r.expectedAmount));

      if (isOrganizerSlot) {
        return {
          name: trimmedName || creatorName,
          email: trimmedEmail || creatorEmail,
          phone: r.phone?.trim() || undefined,
          claimedByUserId: authResult.user.userId,
          isOpenSlot: false,
          expectedAmount,
        };
      }

      const hasAssignedIdentity = Boolean(r.claimedByUserId || trimmedEmail);
      return {
        name: trimmedName || `Open Share #${idx + 1}`,
        email: trimmedEmail || undefined,
        phone: r.phone?.trim() || undefined,
        claimedByUserId: r.claimedByUserId?.trim() || undefined,
        isOpenSlot:
          r.isOpenSlot !== undefined ? r.isOpenSlot : !hasAssignedIdentity,
        expectedAmount,
      };
    });

    for (const mate of sanitizedRoommates) {
      if (mate.email && !EMAIL_REGEX.test(mate.email)) {
        return NextResponse.json(
          { error: `Invalid email address "${mate.email}". Leave email blank for open slots.` },
          { status: 400 },
        );
      }
      if (!Number.isFinite(mate.expectedAmount) || mate.expectedAmount < 1) {
        return NextResponse.json(
          { error: "Each roommate share must be at least NGN 1." },
          { status: 400 },
        );
      }
    }

    const shareTotal = sanitizedRoommates.reduce(
      (sum, mate) => sum + mate.expectedAmount,
      0,
    );
    if (shareTotal !== targetAmount) {
      return NextResponse.json(
        {
          error: `Roommate shares sum to NGN ${shareTotal.toLocaleString()}, which does not match target NGN ${targetAmount.toLocaleString()}.`,
        },
        { status: 400 },
      );
    }

    const slug = generatePotSlug(body.title);

    let linkedHousehold: {
      householdId: Id<"households">;
      householdSlug: string;
      householdName: string;
      area?: string;
    } | null = null;

    if (body.householdSlug?.trim()) {
      const hh = await fetchQuery(api.households.getBySlug, {
        slug: body.householdSlug.trim(),
      });
      if (hh) {
        linkedHousehold = {
          householdId: hh.household._id,
          householdSlug: hh.household.slug,
          householdName: hh.household.name,
          area: hh.household.area,
        };
      }
    }

    const effectiveArea =
      body.hostelOrArea?.trim() || linkedHousehold?.area || undefined;

    const created = await fetchMutation(api.pots.createPot, {
      slug,
      title: body.title.trim(),
      ...(effectiveArea ? { hostelOrArea: effectiveArea } : {}),
      ...(linkedHousehold
        ? {
            householdId: linkedHousehold.householdId,
            householdSlug: linkedHousehold.householdSlug,
            householdName: linkedHousehold.householdName,
          }
        : {}),
      category: body.category,
      creatorUserId: authResult.user.userId,
      creatorName,
      creatorEmail,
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
