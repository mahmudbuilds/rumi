import { NextRequest, NextResponse } from "next/server";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../../../../convex/_generated/api";
import { createConvexServerToken } from "@/lib/convex-server";
import { isServerConvexConfigured, requireAuthenticatedUser } from "@/lib/auth";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const authResult = await requireAuthenticatedUser(
      "Sign in to your rumi account to delete a household.",
    );
    if (!authResult.ok) return authResult.response;

    if (!isServerConvexConfigured()) {
      return NextResponse.json(
        { error: "Database is not configured for this deployment." },
        { status: 503 },
      );
    }

    const { slug } = await context.params;
    const record = await fetchQuery(api.households.getBySlugServer, {
      serverToken: createConvexServerToken(),
      slug,
    });
    if (!record) {
      return NextResponse.json(
        { error: "Household not found." },
        { status: 404 },
      );
    }

    const result = await fetchMutation(api.households.deleteHousehold, {
      serverToken: createConvexServerToken(),
      householdId: record.household._id,
      actorUserId: authResult.user.userId,
      actorEmail: authResult.user.email,
    });

    await fetchMutation(api.audit.logEvent, {
      serverToken: createConvexServerToken(),
      eventType: "household_deleted",
      endpoint: `DELETE /api/households/${slug}`,
      status: "success",
      summary: `${authResult.user.fullName} deleted household "${result.name}" (${result.unlinkedPotCount} historical pot(s) preserved)`,
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Could not delete household.",
      },
      { status: 400 },
    );
  }
}
