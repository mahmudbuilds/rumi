import { NextRequest, NextResponse } from "next/server";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../../../../../convex/_generated/api";
import type { Id } from "../../../../../../convex/_generated/dataModel";
import { isServerConvexConfigured, requireAuthenticatedUser } from "@/lib/auth";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const authResult = await requireAuthenticatedUser(
      "Sign in to manage household members.",
    );
    if (!authResult.ok) return authResult.response;

    if (!isServerConvexConfigured()) {
      return NextResponse.json(
        { error: "Database is not configured for this deployment." },
        { status: 503 },
      );
    }

    const { slug } = await context.params;
    const record = await fetchQuery(api.households.getBySlug, { slug });
    if (!record) {
      return NextResponse.json(
        { error: "Household not found." },
        { status: 404 },
      );
    }

    const body = (await req.json()) as {
      action?: "add" | "remove";
      name?: string;
      email?: string;
      phone?: string;
      memberId?: string;
    };

    if (body.action === "remove") {
      if (!body.memberId) {
        return NextResponse.json(
          { error: "Missing memberId." },
          { status: 400 },
        );
      }

      await fetchMutation(api.households.removeMember, {
        householdId: record.household._id,
        memberId: body.memberId as Id<"householdMembers">,
        actorUserId: authResult.user.userId,
        actorEmail: authResult.user.email,
      });

      return NextResponse.json({ removed: true });
    }

    const name = body.name?.trim() ?? "";
    const email = body.email?.trim().toLowerCase() ?? "";
    const phone = body.phone?.trim() ?? "";

    if (!name) {
      return NextResponse.json(
        { error: "Roommate name is required." },
        { status: 400 },
      );
    }

    if (email && !EMAIL_REGEX.test(email)) {
      return NextResponse.json(
        { error: `Invalid email address "${email}".` },
        { status: 400 },
      );
    }

    const memberId = await fetchMutation(api.households.addMember, {
      householdId: record.household._id,
      actorUserId: authResult.user.userId,
      actorEmail: authResult.user.email,
      name,
      ...(email ? { email } : {}),
      ...(phone ? { phone } : {}),
    });

    return NextResponse.json({ memberId });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Could not update household members.",
      },
      { status: 400 },
    );
  }
}
