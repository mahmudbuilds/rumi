import { NextRequest, NextResponse } from "next/server";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
import { createConvexServerToken } from "@/lib/convex-server";
import { generateSecurePotSlug } from "@/lib/ids";
import {
  isServerConvexConfigured,
  parseJsonObject,
  requireAuthenticatedUser,
} from "@/lib/auth";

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

    const parsed = await parseJsonObject<CreatePotRequestBody>(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;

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

    const cleanTitle = body.title?.trim() ?? "";
    if (cleanTitle.length < 2 || cleanTitle.length > 80) {
      return NextResponse.json(
        { error: "Pot title must be between 2 and 80 characters." },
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
    if (
      !Number.isFinite(targetAmount) ||
      targetAmount < 100 ||
      targetAmount > 10_000_000
    ) {
      return NextResponse.json(
        { error: "Target amount must be between NGN 100 and NGN 10,000,000." },
        { status: 400 },
      );
    }

    if (body.category === "electricity") {
      const elec = body.electricityDetails;
      if (!elec?.meterNumber?.trim() || !elec.serviceId?.trim()) {
        return NextResponse.json(
          { error: "Validate the electricity meter before creating this pot." },
          { status: 400 },
        );
      }
      const minAmt = Math.max(100, Number(elec.minimumAmount) || 500);
      if (targetAmount < minAmt) {
        return NextResponse.json(
          {
            error: `Electricity amount must be at least NGN ${minAmt.toLocaleString()}.`,
          },
          { status: 400 },
        );
      }
    }

    if (body.category === "data") {
      const dd = body.dataDetails;
      const digitsOnly = (dd?.phoneNumber ?? "").replace(/\D/g, "");
      if (!dd?.productId?.trim() || !dd.serviceId?.trim()) {
        return NextResponse.json(
          { error: "Select a data plan before creating this pot." },
          { status: 400 },
        );
      }
      if (digitsOnly.length < 10 || digitsOnly.length > 14) {
        return NextResponse.json(
          { error: "Enter a valid Nigerian phone or MiFi SIM number." },
          { status: 400 },
        );
      }
    }

    if (body.category === "payout") {
      const pd = body.payoutDetails;
      if (
        !pd?.bankCode?.trim() ||
        !pd.accountNumber?.trim() ||
        !/^\d{10}$/.test(pd.accountNumber.trim()) ||
        !pd.accountName?.trim()
      ) {
        return NextResponse.json(
          {
            error:
              "Verify the 10-digit recipient bank account before creating this pot.",
          },
          { status: 400 },
        );
      }
    }

    const creatorEmail =
      authResult.user.email || body.creatorEmail?.trim().toLowerCase() || "";
    const creatorName = (
      body.creatorName?.trim() || authResult.user.fullName
    ).slice(0, 80);

    if (!creatorName || !EMAIL_REGEX.test(creatorEmail)) {
      return NextResponse.json(
        { error: "Creator name and valid email are required." },
        { status: 400 },
      );
    }

    // Verify household membership before linking or accepting member userIds
    let linkedHousehold: {
      householdId: Id<"households">;
      householdSlug: string;
      householdName: string;
      area?: string;
      memberUserIds: Set<string>;
    } | null = null;

    if (body.householdSlug?.trim()) {
      const hh = await fetchQuery(api.households.getBySlugServer, {
        serverToken: createConvexServerToken(),
        slug: body.householdSlug.trim(),
      });
      if (!hh) {
        return NextResponse.json(
          { error: "Selected household was not found." },
          { status: 404 },
        );
      }

      const normalizedActorEmail = authResult.user.email.trim().toLowerCase();
      const isMember =
        hh.household.creatorUserId === authResult.user.userId ||
        hh.members.some(
          (m) =>
            m.userId === authResult.user.userId ||
            (Boolean(normalizedActorEmail) &&
              m.email?.toLowerCase() === normalizedActorEmail),
        );

      if (!isMember) {
        return NextResponse.json(
          {
            error:
              "You must be a member of that household to create bills under it.",
          },
          { status: 403 },
        );
      }

      linkedHousehold = {
        householdId: hh.household._id,
        householdSlug: hh.household.slug,
        householdName: hh.household.name,
        area: hh.household.area,
        memberUserIds: new Set(
          hh.members
            .map((m) => m.userId)
            .filter((id): id is string => Boolean(id)),
        ),
      };
    }

    const sanitizedRoommates = body.roommates.map((r, idx) => {
      const isOrganizerSlot = idx === 0;
      const trimmedEmail = r.email?.trim().toLowerCase() || "";
      const trimmedName = (r.name?.trim() || "").slice(0, 60);
      const expectedAmount = Math.round(Number(r.expectedAmount));

      if (isOrganizerSlot) {
        return {
          name: trimmedName || creatorName,
          email: trimmedEmail || creatorEmail,
          phone: r.phone?.trim().slice(0, 24) || undefined,
          claimedByUserId: authResult.user.userId,
          isOpenSlot: false,
          expectedAmount,
        };
      }

      // Only allow assigning claimedByUserId to verified members of the linked household
      const requestedUserId = r.claimedByUserId?.trim() || "";
      const safeClaimedByUserId =
        requestedUserId && linkedHousehold?.memberUserIds.has(requestedUserId)
          ? requestedUserId
          : undefined;

      const hasAssignedIdentity = Boolean(safeClaimedByUserId || trimmedEmail);
      return {
        name: trimmedName || `Open Share #${idx + 1}`,
        email: trimmedEmail || undefined,
        phone: r.phone?.trim().slice(0, 24) || undefined,
        claimedByUserId: safeClaimedByUserId,
        isOpenSlot:
          r.isOpenSlot !== undefined ? r.isOpenSlot : !hasAssignedIdentity,
        expectedAmount,
      };
    });

    for (const mate of sanitizedRoommates) {
      if (mate.email && !EMAIL_REGEX.test(mate.email)) {
        return NextResponse.json(
          {
            error: `Invalid email address "${mate.email}". Leave email blank for open slots.`,
          },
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

    const effectiveArea =
      body.hostelOrArea?.trim().slice(0, 80) ||
      linkedHousehold?.area ||
      undefined;

    const cleanPayoutDetails =
      body.category === "payout" && body.payoutDetails
        ? {
            ...body.payoutDetails,
            accountNumber: body.payoutDetails.accountNumber.trim(),
            narration: (body.payoutDetails.narration ?? "").trim().slice(0, 100),
          }
        : undefined;

    // Retry on rare cryptographic slug collision
    let created: { potId: Id<"pots">; slug: string } | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      const slug = generateSecurePotSlug(cleanTitle);
      try {
        created = await fetchMutation(api.pots.createPot, {
          serverToken: createConvexServerToken(),
          slug,
          title: cleanTitle,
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
            body.category === "electricity"
              ? body.electricityDetails
              : undefined,
          dataDetails: body.category === "data" ? body.dataDetails : undefined,
          payoutDetails: cleanPayoutDetails,
          roommates: sanitizedRoommates,
        });
        break;
      } catch (err) {
        if (err instanceof Error && err.message.includes("SLUG_COLLISION")) {
          continue;
        }
        throw err;
      }
    }

    if (!created) {
      return NextResponse.json(
        { error: "Could not allocate a unique pot link. Please try again." },
        { status: 500 },
      );
    }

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
