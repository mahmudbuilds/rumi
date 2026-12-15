import { NextRequest, NextResponse } from "next/server";
import { fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../../../../convex/_generated/api";
import { createConvexServerToken } from "@/lib/convex-server";
import {
  isServerConvexConfigured,
  parseJsonObject,
  requireAuthenticatedUser,
} from "@/lib/auth";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const authResult = await requireAuthenticatedUser(
      "Sign in to your rumi account to archive or restore a pot.",
    );
    if (!authResult.ok) return authResult.response;

    if (!isServerConvexConfigured()) {
      return NextResponse.json(
        { error: "Database is not configured for this deployment." },
        { status: 503 },
      );
    }

    const { slug } = await context.params;
    const record = await fetchQuery(api.pots.getBySlugServer, {
      serverToken: createConvexServerToken(),
      slug,
    });
    if (!record) {
      return NextResponse.json({ error: "Pot not found." }, { status: 404 });
    }

    const parsed = await parseJsonObject<{ archived?: boolean }>(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.body;

    if (typeof body.archived !== "boolean") {
      return NextResponse.json(
        { error: "Expected a boolean 'archived' flag." },
        { status: 400 },
      );
    }

    const updated = await fetchMutation(api.pots.setPotArchived, {
      serverToken: createConvexServerToken(),
      potId: record.pot._id,
      archived: body.archived,
      actorUserId: authResult.user.userId,
      actorEmail: authResult.user.email,
    });

    await fetchMutation(api.audit.logEvent, {
      serverToken: createConvexServerToken(),
      potId: record.pot._id,
      potSlug: updated.slug,
      eventType: body.archived ? "pot_archived" : "pot_unarchived",
      endpoint: `PATCH /api/pots/${slug}`,
      status: "success",
      summary: body.archived
        ? `${authResult.user.fullName} archived pot "${updated.title}"`
        : `${authResult.user.fullName} restored pot "${updated.title}" from archive`,
    });

    return NextResponse.json({
      archived: body.archived,
      archivedAt: updated.archivedAt,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Could not update pot archive state.",
      },
      { status: 400 },
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const authResult = await requireAuthenticatedUser(
      "Sign in to your rumi account to delete a pot.",
    );
    if (!authResult.ok) return authResult.response;

    if (!isServerConvexConfigured()) {
      return NextResponse.json(
        { error: "Database is not configured for this deployment." },
        { status: 503 },
      );
    }

    const { slug } = await context.params;
    const record = await fetchQuery(api.pots.getBySlugServer, {
      serverToken: createConvexServerToken(),
      slug,
    });
    if (!record) {
      return NextResponse.json({ error: "Pot not found." }, { status: 404 });
    }

    const deleted = await fetchMutation(api.pots.deletePot, {
      serverToken: createConvexServerToken(),
      potId: record.pot._id,
      actorUserId: authResult.user.userId,
      actorEmail: authResult.user.email,
    });

    await fetchMutation(api.audit.logEvent, {
      serverToken: createConvexServerToken(),
      potSlug: deleted.slug,
      eventType: "pot_deleted",
      endpoint: `DELETE /api/pots/${slug}`,
      status: "success",
      summary: `${authResult.user.fullName} permanently deleted untouched pot "${deleted.title}"`,
    });

    return NextResponse.json({
      deleted: true,
      slug: deleted.slug,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Could not delete pot.",
      },
      { status: 400 },
    );
  }
}
