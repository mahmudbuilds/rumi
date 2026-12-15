import { NextRequest, NextResponse } from "next/server";
import { fetchMutation } from "convex/nextjs";
import { api } from "../../../../convex/_generated/api";
import { createConvexServerToken } from "@/lib/convex-server";
import {
  generateSecureHouseholdSlug,
  generateSecureInviteCode,
} from "@/lib/ids";
import {
  isServerConvexConfigured,
  parseJsonObject,
  requireAuthenticatedUser,
} from "@/lib/auth";

interface CreateHouseholdBody {
  name?: string;
  area?: string;
  initialMembers?: Array<{
    name?: string;
    email?: string;
    phone?: string;
  }>;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuthenticatedUser(
      "Sign in to create a household.",
    );
    if (!authResult.ok) return authResult.response;

    if (!isServerConvexConfigured()) {
      return NextResponse.json(
        { error: "Database is not configured for this deployment." },
        { status: 503 },
      );
    }

    const parsed = await parseJsonObject<CreateHouseholdBody>(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;

    const name = body.name?.trim() ?? "";
    const area = body.area?.trim().slice(0, 80) ?? "";

    if (name.length < 2 || name.length > 60) {
      return NextResponse.json(
        { error: "Household name must be between 2 and 60 characters." },
        { status: 400 },
      );
    }

    const sanitizedMembers: Array<{
      name: string;
      email?: string;
      phone?: string;
    }> = [];

    for (const member of body.initialMembers ?? []) {
      const mName = (member.name?.trim() ?? "").slice(0, 60);
      const mEmail = member.email?.trim().toLowerCase() ?? "";
      const mPhone = (member.phone?.trim() ?? "").slice(0, 24);
      if (!mName) continue;
      if (mEmail && !EMAIL_REGEX.test(mEmail)) {
        return NextResponse.json(
          { error: `Invalid email address "${mEmail}" for ${mName}.` },
          { status: 400 },
        );
      }
      sanitizedMembers.push({
        name: mName,
        ...(mEmail ? { email: mEmail } : {}),
        ...(mPhone ? { phone: mPhone } : {}),
      });
    }

    if (sanitizedMembers.length > 24) {
      return NextResponse.json(
        { error: "Households support up to 25 members total." },
        { status: 400 },
      );
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      const slug = generateSecureHouseholdSlug(name);
      const inviteCode = generateSecureInviteCode();
      try {
        const created = await fetchMutation(api.households.createHousehold, {
          serverToken: createConvexServerToken(),
          slug,
          name,
          ...(area ? { area } : {}),
          inviteCode,
          creatorUserId: authResult.user.userId,
          creatorName: authResult.user.fullName,
          creatorEmail: authResult.user.email,
          ...(sanitizedMembers.length > 0
            ? { initialMembers: sanitizedMembers }
            : {}),
        });

        return NextResponse.json({
          householdId: created.householdId,
          slug: created.slug,
          inviteCode: created.inviteCode,
        });
      } catch (err) {
        if (
          err instanceof Error &&
          (err.message.includes("SLUG_COLLISION") ||
            err.message.includes("INVITE_COLLISION"))
        ) {
          continue;
        }
        throw err;
      }
    }

    return NextResponse.json(
      { error: "Could not allocate a unique household invite code. Try again." },
      { status: 500 },
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to create household.",
      },
      { status: 500 },
    );
  }
}
