import { NextRequest, NextResponse } from "next/server";
import { fetchMutation } from "convex/nextjs";
import { api } from "../../../../../convex/_generated/api";
import { createConvexServerToken } from "@/lib/convex-server";
import {
  isServerConvexConfigured,
  parseJsonObject,
  requireAuthenticatedUser,
} from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";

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

    const rl = checkRateLimit(
      `household-join:${authResult.user.userId}`,
      12,
      10 * 60 * 1000,
    );
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many join attempts. Please wait a few minutes." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
      );
    }

    const parsed = await parseJsonObject<{
      inviteCode?: string;
      slug?: string;
    }>(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;

    const inviteCode = body.inviteCode?.trim().toUpperCase() ?? "";
    const slug = body.slug?.trim() ?? "";

    // Always require a valid invite code — never allow joining by public slug alone
    if (!inviteCode || inviteCode.length < 4) {
      return NextResponse.json(
        {
          error:
            "A valid household invite code is required to join. Ask your flat admin for the code or full invite link.",
        },
        { status: 400 },
      );
    }

    const joined = await fetchMutation(api.households.joinHousehold, {
      serverToken: createConvexServerToken(),
      inviteCode,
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
