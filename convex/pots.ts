import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import {
  contributionStatusValidator,
  potCategoryValidator,
  potStatusValidator,
} from "./schema";

const electricityDetailsValidator = v.object({
  serviceId: v.string(),
  providerName: v.string(),
  meterNumber: v.string(),
  meterType: v.union(v.literal("prepaid"), v.literal("postpaid")),
  customerName: v.string(),
  customerAddress: v.string(),
  minimumAmount: v.number(),
});

const dataDetailsValidator = v.object({
  serviceId: v.string(),
  providerName: v.string(),
  productId: v.string(),
  planName: v.string(),
  phoneNumber: v.string(),
});

const payoutDetailsValidator = v.object({
  bankCode: v.string(),
  bankName: v.string(),
  accountNumber: v.string(),
  accountName: v.string(),
  narration: v.string(),
});

const virtualAccountValidator = v.object({
  reference: v.string(),
  accountNumber: v.string(),
  accountName: v.string(),
  bankCode: v.string(),
  bankName: v.string(),
  accountType: v.string(),
});

const fulfillmentValidator = v.object({
  reference: v.string(),
  status: v.union(
    v.literal("pending"),
    v.literal("successful"),
    v.literal("failed"),
  ),
  token: v.optional(v.string()),
  units: v.optional(v.string()),
  providerMessage: v.optional(v.string()),
  completedAt: v.number(),
  mode: v.union(v.literal("live_novac"), v.literal("sandbox_simulated")),
});

const potDocValidator = v.object({
  _id: v.id("pots"),
  _creationTime: v.number(),
  slug: v.string(),
  title: v.string(),
  hostelOrArea: v.optional(v.string()),
  category: potCategoryValidator,
  creatorName: v.string(),
  creatorEmail: v.string(),
  targetAmount: v.number(),
  collectedAmount: v.number(),
  currency: v.literal("NGN"),
  status: potStatusValidator,
  splitMode: v.union(v.literal("equal"), v.literal("custom")),
  electricityDetails: v.optional(electricityDetailsValidator),
  dataDetails: v.optional(dataDetailsValidator),
  payoutDetails: v.optional(payoutDetailsValidator),
  virtualAccount: v.optional(virtualAccountValidator),
  fulfillment: v.optional(fulfillmentValidator),
  createdAt: v.number(),
});

const contributionDocValidator = v.object({
  _id: v.id("contributions"),
  _creationTime: v.number(),
  potId: v.id("pots"),
  potSlug: v.string(),
  roommateName: v.string(),
  roommateEmail: v.string(),
  roommatePhone: v.optional(v.string()),
  expectedAmount: v.number(),
  paidAmount: v.number(),
  status: contributionStatusValidator,
  transactionReference: v.optional(v.string()),
  novacChannel: v.optional(v.string()),
  novacDomain: v.optional(v.string()),
  refundReference: v.optional(v.string()),
  paidAt: v.optional(v.number()),
});

export const listRecent = query({
  args: {
    limit: v.optional(v.number()),
  },
  returns: v.array(
    v.object({
      pot: potDocValidator,
      paidCount: v.number(),
      totalContributors: v.number(),
    }),
  ),
  handler: async (ctx, args) => {
    const cap = Math.min(Math.max(args.limit ?? 20, 1), 50);
    const pots = await ctx.db
      .query("pots")
      .withIndex("by_createdAt")
      .order("desc")
      .take(cap);

    const results = [];
    for (const pot of pots) {
      const contribs = await ctx.db
        .query("contributions")
        .withIndex("by_potId", (q) => q.eq("potId", pot._id))
        .take(50);
      const paidCount = contribs.filter((c) => c.status === "paid").length;
      results.push({
        pot,
        paidCount,
        totalContributors: contribs.length,
      });
    }
    return results;
  },
});

export const getBySlug = query({
  args: {
    slug: v.string(),
  },
  returns: v.union(
    v.null(),
    v.object({
      pot: potDocValidator,
      contributions: v.array(contributionDocValidator),
    }),
  ),
  handler: async (ctx, args) => {
    const pot = await ctx.db
      .query("pots")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .first();
    if (!pot) return null;

    const contributions = await ctx.db
      .query("contributions")
      .withIndex("by_potId", (q) => q.eq("potId", pot._id))
      .take(100);

    return { pot, contributions };
  },
});

export const getContributionByReference = query({
  args: {
    transactionReference: v.string(),
  },
  returns: v.union(
    v.null(),
    v.object({
      contribution: contributionDocValidator,
      pot: potDocValidator,
    }),
  ),
  handler: async (ctx, args) => {
    const contribution = await ctx.db
      .query("contributions")
      .withIndex("by_transactionReference", (q) =>
        q.eq("transactionReference", args.transactionReference),
      )
      .first();
    if (!contribution) return null;

    const pot = await ctx.db.get(contribution.potId);
    if (!pot) return null;

    return { contribution, pot };
  },
});

export const createPot = mutation({
  args: {
    slug: v.string(),
    title: v.string(),
    hostelOrArea: v.optional(v.string()),
    category: potCategoryValidator,
    creatorName: v.string(),
    creatorEmail: v.string(),
    targetAmount: v.number(),
    splitMode: v.union(v.literal("equal"), v.literal("custom")),
    electricityDetails: v.optional(electricityDetailsValidator),
    dataDetails: v.optional(dataDetailsValidator),
    payoutDetails: v.optional(payoutDetailsValidator),
    roommates: v.array(
      v.object({
        name: v.string(),
        email: v.string(),
        phone: v.optional(v.string()),
        expectedAmount: v.number(),
      }),
    ),
  },
  returns: v.object({
    potId: v.id("pots"),
    slug: v.string(),
  }),
  handler: async (ctx, args) => {
    if (args.targetAmount < 100) {
      throw new Error("Target amount must be at least NGN 100.");
    }
    if (args.roommates.length < 1) {
      throw new Error("At least one roommate contributor is required.");
    }

    const potId = await ctx.db.insert("pots", {
      slug: args.slug,
      title: args.title,
      ...(args.hostelOrArea ? { hostelOrArea: args.hostelOrArea } : {}),
      category: args.category,
      creatorName: args.creatorName,
      creatorEmail: args.creatorEmail,
      targetAmount: args.targetAmount,
      collectedAmount: 0,
      currency: "NGN",
      status: "collecting",
      splitMode: args.splitMode,
      electricityDetails: args.electricityDetails,
      dataDetails: args.dataDetails,
      payoutDetails: args.payoutDetails,
      createdAt: Date.now(),
    });

    for (const mate of args.roommates) {
      await ctx.db.insert("contributions", {
        potId,
        potSlug: args.slug,
        roommateName: mate.name,
        roommateEmail: mate.email,
        roommatePhone: mate.phone,
        expectedAmount: mate.expectedAmount,
        paidAmount: 0,
        status: "unpaid",
      });
    }

    return { potId, slug: args.slug };
  },
});

export const attachVirtualAccount = mutation({
  args: {
    potId: v.id("pots"),
    virtualAccount: virtualAccountValidator,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const pot = await ctx.db.get(args.potId);
    if (!pot) throw new Error("Pot not found");
    await ctx.db.patch(args.potId, {
      virtualAccount: args.virtualAccount,
    });
    return null;
  },
});

export const markContributionInitiated = mutation({
  args: {
    contributionId: v.id("contributions"),
    transactionReference: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const contribution = await ctx.db.get(args.contributionId);
    if (!contribution) throw new Error("Contribution not found");
    if (contribution.status === "paid") return null;

    await ctx.db.patch(args.contributionId, {
      status: "initiated",
      transactionReference: args.transactionReference,
    });
    return null;
  },
});

/**
 * Idempotently records a server-verified Novac payment and atomically checks
 * whether the pot has reached 100% funding and should trigger auto-fulfillment.
 */
export const recordVerifiedPayment = mutation({
  args: {
    transactionReference: v.string(),
    amount: v.number(),
    channel: v.optional(v.string()),
    domain: v.optional(v.string()),
  },
  returns: v.object({
    alreadyProcessed: v.boolean(),
    shouldFulfill: v.boolean(),
    potId: v.id("pots"),
    potSlug: v.string(),
    collectedAmount: v.number(),
    targetAmount: v.number(),
  }),
  handler: async (ctx, args) => {
    const contribution = await ctx.db
      .query("contributions")
      .withIndex("by_transactionReference", (q) =>
        q.eq("transactionReference", args.transactionReference),
      )
      .first();

    if (!contribution) {
      throw new Error(
        `No contribution found for reference ${args.transactionReference}`,
      );
    }

    const pot = await ctx.db.get(contribution.potId);
    if (!pot) {
      throw new Error("Pot not found for contribution");
    }

    if (contribution.status === "paid") {
      return {
        alreadyProcessed: true,
        shouldFulfill: false,
        potId: pot._id,
        potSlug: pot.slug,
        collectedAmount: pot.collectedAmount,
        targetAmount: pot.targetAmount,
      };
    }

    await ctx.db.patch(contribution._id, {
      status: "paid",
      paidAmount: args.amount,
      novacChannel: args.channel ?? "card",
      novacDomain: args.domain ?? "test",
      paidAt: Date.now(),
    });

    const allContribs = await ctx.db
      .query("contributions")
      .withIndex("by_potId", (q) => q.eq("potId", pot._id))
      .take(100);

    const newCollected = allContribs.reduce((sum, item) => {
      if (item._id === contribution._id) return sum + args.amount;
      return item.status === "paid" ? sum + item.paidAmount : sum;
    }, 0);

    const reachedGoal =
      newCollected >= pot.targetAmount && pot.status === "collecting";

    await ctx.db.patch(pot._id, {
      collectedAmount: newCollected,
      status: reachedGoal ? "fulfilling" : pot.status,
    });

    return {
      alreadyProcessed: false,
      shouldFulfill: reachedGoal,
      potId: pot._id,
      potSlug: pot.slug,
      collectedAmount: newCollected,
      targetAmount: pot.targetAmount,
    };
  },
});

export const recordFulfillment = mutation({
  args: {
    potId: v.id("pots"),
    fulfillment: fulfillmentValidator,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const pot = await ctx.db.get(args.potId);
    if (!pot) throw new Error("Pot not found");

    const nextStatus =
      args.fulfillment.status === "failed" ? "failed" : "fulfilled";

    await ctx.db.patch(args.potId, {
      status: nextStatus,
      fulfillment: args.fulfillment,
    });
    return null;
  },
});

export const markPotRefunding = mutation({
  args: {
    potId: v.id("pots"),
  },
  returns: v.array(contributionDocValidator),
  handler: async (ctx, args) => {
    const pot = await ctx.db.get(args.potId);
    if (!pot) throw new Error("Pot not found");
    if (pot.status === "fulfilled") {
      throw new Error("Cannot refund a pot that has already been fulfilled.");
    }

    await ctx.db.patch(args.potId, { status: "refunding" });

    const contribs = await ctx.db
      .query("contributions")
      .withIndex("by_potId", (q) => q.eq("potId", args.potId))
      .take(100);

    return contribs.filter((c) => c.status === "paid" && c.transactionReference);
  },
});

export const markContributionRefunded = mutation({
  args: {
    contributionId: v.id("contributions"),
    refundReference: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.patch(args.contributionId, {
      status: "refunded",
      refundReference: args.refundReference,
    });
    return null;
  },
});

export const finalizePotRefunded = mutation({
  args: {
    potId: v.id("pots"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.patch(args.potId, {
      status: "refunded",
      collectedAmount: 0,
    });
    return null;
  },
});
