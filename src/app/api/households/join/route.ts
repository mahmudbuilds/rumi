import { NextRequest, NextResponse } from "next/server";
import { fetchMutation } from "convex/nextjs";
import { api } from "../../../../../convex/_generated/api";
import { isServerConvexConfigured, requireAuthenticatedUser } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuthenticatedUser(
      "Sign in to join this household.",
    );
    if (!authResult.ok) return authResult.response;

    if (!isServerConvexConfigured()) {
      return NextResponse.json(
        { error: "Database is not configured for this deployment." },
        { status: 503 },
      );
    }

    const body = (await req.json()) as {
      inviteCode?: string;
      slug?: string;
    };

    const inviteCode = body.inviteCode?.trim().toUpperCase() ?? "";
    const slug = body.slug?.trim() ?? "";

    if (!inviteCode && !slug) {
      return NextResponse.json(
        { error: "Enter a household invite code or use an invite link." },
        { status: 400 },
      );
    }

    const joined = await fetchMutation(api.households.joinHousehold, {
      ...(inviteCode ? { inviteCode } : {}),
      ...(slug ? { slug } : {}),
      userId: authResult.user.userId,
      name: authResult.user.fullName,
      email: authResult.user.email,
    });

    return NextResponse.json(joined);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Could not join household.",
      },
      { status: 400 },
    );
  }
}
