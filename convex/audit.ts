import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { auditEventTypeValidator } from "./schema";

const auditDocValidator = v.object({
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
  payloadPreview: v.optional(v.string()),
  createdAt: v.number(),
});

export const logEvent = mutation({
  args: {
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
    return await ctx.db.insert("novacAuditLogs", {
      ...args,
      createdAt: Date.now(),
    });
  },
});

export const listRecent = query({
  args: {
    limit: v.optional(v.number()),
  },
  returns: v.array(auditDocValidator),
  handler: async (ctx, args) => {
    const cap = Math.min(Math.max(args.limit ?? 30, 1), 100);
    return await ctx.db
      .query("novacAuditLogs")
      .withIndex("by_createdAt")
      .order("desc")
      .take(cap);
  },
});

export const listByPot = query({
  args: {
    potId: v.id("pots"),
    limit: v.optional(v.number()),
  },
  returns: v.array(auditDocValidator),
  handler: async (ctx, args) => {
    const cap = Math.min(Math.max(args.limit ?? 30, 1), 100);
    return await ctx.db
      .query("novacAuditLogs")
      .withIndex("by_potId", (q) => q.eq("potId", args.potId))
      .order("desc")
      .take(cap);
  },
});
