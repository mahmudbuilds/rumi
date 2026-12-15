import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { auditEventTypeValidator } from "./schema";
import {
  isIdentityMatch,
  normalizeEmail,
  requireServerAuth,
  resolveVerifiedViewer,
} from "./lib/auth";

const publicAuditDocValidator = v.object({
  _id: v.id("novacAuditLogs"),
  _creationTime: v.number(),
  potId: v.optional(v.id("pots")),
  potSlug: v.optional(v.string()),
  eventType: auditEventTypeValidator,
  endpoint: v.string(),
  reference: v.optional(v.string()),
  status: v.union(
    v.literal("success"),
    v.literal("pending"),
    v.literal("error"),
  ),
  summary: v.string(),
  createdAt: v.number(),
});

export const logEvent = mutation({
  args: {
    serverToken: v.string(),
    potId: v.optional(v.id("pots")),
    potSlug: v.optional(v.string()),
    eventType: auditEventTypeValidator,
    endpoint: v.string(),
    reference: v.optional(v.string()),
    status: v.union(
      v.literal("success"),
      v.literal("pending"),
      v.literal("error"),
    ),
    summary: v.string(),
    payloadPreview: v.optional(v.string()),
  },
  returns: v.id("novacAuditLogs"),
  handler: async (ctx, args) => {
    await requireServerAuth(args.serverToken);
    const { serverToken: _serverToken, ...doc } = args;
    void _serverToken;
    return await ctx.db.insert("novacAuditLogs", {
      ...doc,
      createdAt: Date.now(),
    });
  },
});

/**
 * Returns recent activity strictly scoped to pots the verified viewer
 * organized or participates in. Strips internal `payloadPreview`.
 */
export const listForViewer = query({
  args: {
    viewerToken: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  returns: v.array(publicAuditDocValidator),
  handler: async (ctx, args) => {
    const viewer = await resolveVerifiedViewer(ctx, args.viewerToken);
    if (!viewer) return [];

    const cap = Math.min(Math.max(args.limit ?? 10, 1), 40);
    const viewerEmail = normalizeEmail(viewer.email);

    const potIds = new Set<Id<"pots">>();

    const createdByUser = await ctx.db
      .query("pots")
      .withIndex("by_creatorUserId", (q) => q.eq("creatorUserId", viewer.userId))
      .take(100);
    for (const pot of createdByUser) potIds.add(pot._id);

    if (viewerEmail) {
      const createdByEmail = await ctx.db
        .query("pots")
        .withIndex("by_creatorEmail", (q) => q.eq("creatorEmail", viewerEmail))
        .take(100);
      for (const pot of createdByEmail) potIds.add(pot._id);
    }

    const joinedByUser = await ctx.db
      .query("contributions")
      .withIndex("by_claimedByUserId", (q) =>
        q.eq("claimedByUserId", viewer.userId),
      )
      .take(100);
    for (const c of joinedByUser) potIds.add(c.potId);

    if (viewerEmail) {
      const joinedByEmail = await ctx.db
        .query("contributions")
        .withIndex("by_roommateEmail", (q) =>
          q.eq("roommateEmail", viewerEmail),
        )
        .take(100);
      for (const c of joinedByEmail) potIds.add(c.potId);
    }

    if (potIds.size === 0) return [];

    const collected = [];
    for (const potId of potIds) {
      const logs = await ctx.db
        .query("novacAuditLogs")
        .withIndex("by_potId", (q) => q.eq("potId", potId))
        .order("desc")
        .take(8);
      for (const log of logs) {
        collected.push({
          _id: log._id,
          _creationTime: log._creationTime,
          ...(log.potId ? { potId: log.potId } : {}),
          ...(log.potSlug ? { potSlug: log.potSlug } : {}),
          eventType: log.eventType,
          endpoint: log.endpoint,
          ...(log.reference ? { reference: log.reference } : {}),
          status: log.status,
          summary: log.summary,
          createdAt: log.createdAt,
        });
      }
    }

    collected.sort((a, b) => b.createdAt - a.createdAt);
    return collected.slice(0, cap);
  },
});

/**
 * Returns pot activity strictly to authenticated organizers/participants
 * (or authenticated viewers on an active pot), with raw payload previews stripped.
 */
export const listByPot = query({
  args: {
    potId: v.id("pots"),
    viewerToken: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  returns: v.array(publicAuditDocValidator),
  handler: async (ctx, args) => {
    const viewer = await resolveVerifiedViewer(ctx, args.viewerToken);
    if (!viewer) return [];

    const pot = await ctx.db.get(args.potId);
    if (!pot) return [];

    const isOrganizer = isIdentityMatch(viewer, {
      userId: pot.creatorUserId,
      email: pot.creatorEmail,
    });

    if (!isOrganizer) {
      const contribs = await ctx.db
        .query("contributions")
        .withIndex("by_potId", (q) => q.eq("potId", pot._id))
        .take(100);
      const isParticipant = contribs.some((c) =>
        isIdentityMatch(viewer, {
          userId: c.claimedByUserId,
          email: c.roommateEmail,
        }),
      );
      if (!isParticipant) return [];
    }

    const cap = Math.min(Math.max(args.limit ?? 30, 1), 100);
    const logs = await ctx.db
      .query("novacAuditLogs")
      .withIndex("by_potId", (q) => q.eq("potId", args.potId))
      .order("desc")
      .take(cap);

    return logs.map((log) => ({
      _id: log._id,
      _creationTime: log._creationTime,
      ...(log.potId ? { potId: log.potId } : {}),
      ...(log.potSlug ? { potSlug: log.potSlug } : {}),
      eventType: log.eventType,
      endpoint: log.endpoint,
      ...(log.reference ? { reference: log.reference } : {}),
      status: log.status,
      summary: log.summary,
      createdAt: log.createdAt,
    }));
  },
});
