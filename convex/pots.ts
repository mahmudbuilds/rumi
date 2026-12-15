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
  householdId: v.optional(v.id("households")),
  householdSlug: v.optional(v.string()),
  householdName: v.optional(v.string()),
  category: potCategoryValidator,
  creatorUserId: v.optional(v.string()),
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
  archivedAt: v.optional(v.number()),
  createdAt: v.number(),
});

const contributionDocValidator = v.object({
  _id: v.id("contributions"),
  _creationTime: v.number(),
  potId: v.id("pots"),
  potSlug: v.string(),
  roommateName: v.string(),
  roommateEmail: v.optional(v.string()),
  roommatePhone: v.optional(v.string()),
  claimedByUserId: v.optional(v.string()),
  isOpenSlot: v.optional(v.boolean()),
  expectedAmount: v.number(),
  paidAmount: v.number(),
  status: contributionStatusValidator,
  transactionReference: v.optional(v.string()),
  novacChannel: v.optional(v.string()),
  novacDomain: v.optional(v.string()),
  refundReference: v.optional(v.string()),
  paidAt: v.optional(v.number()),
  lastRemindedAt: v.optional(v.number()),
  reminderCount: v.optional(v.number()),
});

export const listRecent = query({
  args: {
    limit: v.optional(v.number()),
    includeArchived: v.optional(v.boolean()),
  },
  returns: v.array(
    v.object({
      pot: potDocValidator,
      paidCount: v.number(),
      totalContributors: v.number(),
      openSlotsCount: v.number(),
      participantUserIds: v.array(v.string()),
    }),
  ),
  handler: async (ctx, args) => {
    const cap = Math.min(Math.max(args.limit ?? 20, 1), 50);
    const includeArchived = args.includeArchived ?? false;
    const rawPots = await ctx.db
      .query("pots")
      .withIndex("by_createdAt")
      .order("desc")
      .take(includeArchived ? cap : Math.min(cap * 2, 120));

    const pots = (
      includeArchived
        ? rawPots
        : rawPots.filter((pot) => pot.archivedAt === undefined)
    ).slice(0, cap);

    const results = [];
    for (const pot of pots) {
      const contribs = await ctx.db
        .query("contributions")
        .withIndex("by_potId", (q) => q.eq("potId", pot._id))
        .take(50);
      const paidCount = contribs.filter((c) => c.status === "paid").length;
      const openSlotsCount = contribs.filter(
        (c) => c.status !== "paid" && (c.isOpenSlot === true || (!c.claimedByUserId && !c.roommateEmail)),
      ).length;
      const participantUserIds = Array.from(
        new Set(
          contribs
            .map((c) => c.claimedByUserId)
            .filter((id): id is string => Boolean(id)),
        ),
      );
      results.push({
        pot,
        paidCount,
        totalContributors: contribs.length,
        openSlotsCount,
        participantUserIds,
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

export const getByVirtualAccount = query({
  args: {
    accountNumber: v.optional(v.string()),
    reference: v.optional(v.string()),
  },
  returns: v.union(v.null(), potDocValidator),
  handler: async (ctx, args) => {
    const accountNumber = args.accountNumber?.trim();
    if (accountNumber) {
      const byAccount = await ctx.db
        .query("pots")
        .withIndex("by_virtualAccountNumber", (q) =>
          q.eq("virtualAccount.accountNumber", accountNumber),
        )
        .first();
      if (byAccount) return byAccount;
    }

    const reference = args.reference?.trim();
    if (reference) {
      const byRef = await ctx.db
        .query("pots")
        .withIndex("by_virtualAccountReference", (q) =>
          q.eq("virtualAccount.reference", reference),
        )
        .first();
      if (byRef) return byRef;
    }

    return null;
  },
});

export const getByFulfillmentReference = query({
  args: {
    reference: v.string(),
  },
  returns: v.union(v.null(), potDocValidator),
  handler: async (ctx, args) => {
    const reference = args.reference.trim();
    if (!reference) return null;
    return await ctx.db
      .query("pots")
      .withIndex("by_fulfillmentReference", (q) =>
        q.eq("fulfillment.reference", reference),
      )
      .first();
  },
});

export const createPot = mutation({
  args: {
    slug: v.string(),
    title: v.string(),
    hostelOrArea: v.optional(v.string()),
    householdId: v.optional(v.id("households")),
    householdSlug: v.optional(v.string()),
    householdName: v.optional(v.string()),
    category: potCategoryValidator,
    creatorUserId: v.optional(v.string()),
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
        email: v.optional(v.string()),
        phone: v.optional(v.string()),
        claimedByUserId: v.optional(v.string()),
        isOpenSlot: v.optional(v.boolean()),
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
      ...(args.householdId ? { householdId: args.householdId } : {}),
      ...(args.householdSlug ? { householdSlug: args.householdSlug } : {}),
      ...(args.householdName ? { householdName: args.householdName } : {}),
      category: args.category,
      ...(args.creatorUserId ? { creatorUserId: args.creatorUserId } : {}),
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
      const isOpenSlot =
        mate.isOpenSlot !== undefined
          ? mate.isOpenSlot
          : !mate.claimedByUserId && !mate.email;

      await ctx.db.insert("contributions", {
        potId,
        potSlug: args.slug,
        roommateName: mate.name,
        ...(mate.email ? { roommateEmail: mate.email } : {}),
        ...(mate.phone ? { roommatePhone: mate.phone } : {}),
        ...(mate.claimedByUserId ? { claimedByUserId: mate.claimedByUserId } : {}),
        isOpenSlot,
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

export const claimContributionSlot = mutation({
  args: {
    contributionId: v.id("contributions"),
    userId: v.string(),
    userName: v.string(),
    userEmail: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const contribution = await ctx.db.get(args.contributionId);
    if (!contribution) throw new Error("Contribution not found");

    const pot = await ctx.db.get(contribution.potId);
    if (!pot) throw new Error("Pot not found");
    if (pot.status !== "collecting") {
      throw new Error(`Pot is currently ${pot.status} and cannot be modified.`);
    }
    if (contribution.status === "paid") {
      throw new Error("This share has already been paid.");
    }

    const normalizedEmail = args.userEmail.trim().toLowerCase();
    const isAlreadyOwnedByUser =
      contribution.claimedByUserId === args.userId ||
      (Boolean(normalizedEmail) &&
        contribution.roommateEmail?.toLowerCase() === normalizedEmail);
    const isOpen =
      contribution.isOpenSlot === true ||
      (!contribution.claimedByUserId && !contribution.roommateEmail);

    if (!isOpen && !isAlreadyOwnedByUser) {
      throw new Error("This share slot has already been claimed by another roommate.");
    }

    await ctx.db.patch(args.contributionId, {
      roommateName: args.userName.trim() || contribution.roommateName,
      ...(normalizedEmail ? { roommateEmail: normalizedEmail } : {}),
      claimedByUserId: args.userId,
      isOpenSlot: false,
    });
    return null;
  },
});

export const releaseContributionSlot = mutation({
  args: {
    contributionId: v.id("contributions"),
    userId: v.string(),
    userEmail: v.string(),
    fallbackLabel: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const contribution = await ctx.db.get(args.contributionId);
    if (!contribution) throw new Error("Contribution not found");

    const pot = await ctx.db.get(contribution.potId);
    if (!pot) throw new Error("Pot not found");
    if (pot.status !== "collecting") {
      throw new Error("Only active collecting pots can release share slots.");
    }
    if (contribution.status === "paid") {
      throw new Error("Cannot release a share that has already been paid.");
    }

    const normalizedEmail = args.userEmail.trim().toLowerCase();
    const isOrganizer =
      (pot.creatorUserId && pot.creatorUserId === args.userId) ||
      (Boolean(normalizedEmail) &&
        pot.creatorEmail.toLowerCase() === normalizedEmail);
    const isOwner =
      contribution.claimedByUserId === args.userId ||
      (Boolean(normalizedEmail) &&
        contribution.roommateEmail?.toLowerCase() === normalizedEmail);

    if (!isOwner && !isOrganizer) {
      throw new Error("You can only release a share slot you claimed.");
    }

    await ctx.db.patch(args.contributionId, {
      roommateName: args.fallbackLabel,
      roommateEmail: undefined,
      claimedByUserId: undefined,
      isOpenSlot: true,
      status: "unpaid",
      transactionReference: undefined,
    });
    return null;
  },
});

export const markContributionInitiated = mutation({
  args: {
    contributionId: v.id("contributions"),
    transactionReference: v.string(),
    claimerUserId: v.optional(v.string()),
    claimerName: v.optional(v.string()),
    claimerEmail: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const contribution = await ctx.db.get(args.contributionId);
    if (!contribution) throw new Error("Contribution not found");
    if (contribution.status === "paid") return null;

    const pot = await ctx.db.get(contribution.potId);
    if (!pot) throw new Error("Pot not found");

    const normalizedEmail = args.claimerEmail?.trim().toLowerCase() ?? "";
    const isOpen =
      contribution.isOpenSlot === true ||
      (!contribution.claimedByUserId && !contribution.roommateEmail);

    if (args.claimerUserId) {
      const isOrganizer =
        (pot.creatorUserId && pot.creatorUserId === args.claimerUserId) ||
        (Boolean(normalizedEmail) &&
          pot.creatorEmail.toLowerCase() === normalizedEmail);
      const isOwner =
        contribution.claimedByUserId === args.claimerUserId ||
        (Boolean(normalizedEmail) &&
          contribution.roommateEmail?.toLowerCase() === normalizedEmail);

      if (!isOpen && !isOwner && !isOrganizer) {
        throw new Error(
          "This share slot has already been claimed by another roommate.",
        );
      }
    }

    const patchData: {
      status: "initiated";
      transactionReference: string;
      claimedByUserId?: string;
      roommateName?: string;
      roommateEmail?: string;
      isOpenSlot?: boolean;
    } = {
      status: "initiated",
      transactionReference: args.transactionReference,
    };

    if (isOpen && args.claimerUserId) {
      patchData.claimedByUserId = args.claimerUserId;
      patchData.isOpenSlot = false;
      if (args.claimerName?.trim()) {
        patchData.roommateName = args.claimerName.trim();
      }
      if (normalizedEmail) {
        patchData.roommateEmail = normalizedEmail;
      }
    } else if (!contribution.claimedByUserId && args.claimerUserId) {
      const emailMatches =
        Boolean(normalizedEmail) &&
        contribution.roommateEmail?.toLowerCase() === normalizedEmail;
      if (emailMatches) {
        patchData.claimedByUserId = args.claimerUserId;
        patchData.isOpenSlot = false;
      }
    }

    await ctx.db.patch(args.contributionId, patchData);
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

export const recordVirtualAccountDeposit = mutation({
  args: {
    potId: v.id("pots"),
    transactionReference: v.string(),
    amount: v.number(),
    originatorName: v.optional(v.string()),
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
    contributionId: v.id("contributions"),
  }),
  handler: async (ctx, args) => {
    const existingByRef = await ctx.db
      .query("contributions")
      .withIndex("by_transactionReference", (q) =>
        q.eq("transactionReference", args.transactionReference),
      )
      .first();

    const pot = await ctx.db.get(args.potId);
    if (!pot) {
      throw new Error("Pot not found for virtual account deposit");
    }

    if (existingByRef && existingByRef.status === "paid") {
      return {
        alreadyProcessed: true,
        shouldFulfill: false,
        potId: pot._id,
        potSlug: pot.slug,
        collectedAmount: pot.collectedAmount,
        targetAmount: pot.targetAmount,
        contributionId: existingByRef._id,
      };
    }

    const allContribs = await ctx.db
      .query("contributions")
      .withIndex("by_potId", (q) => q.eq("potId", pot._id))
      .take(100);

    const unpaid = allContribs.filter(
      (c) => c.status !== "paid" && c.status !== "refunded",
    );
    const isSlotOpen = (c: (typeof unpaid)[number]) =>
      c.isOpenSlot === true || (!c.claimedByUserId && !c.roommateEmail);

    // Prefer an open slot whose expectedAmount matches the transfer, then any unpaid exact match
    const exactMatch =
      unpaid.find((c) => isSlotOpen(c) && c.expectedAmount === args.amount) ??
      unpaid.find((c) => c.expectedAmount === args.amount);

    const senderName = args.originatorName?.trim();
    let matchedId: typeof allContribs[number]["_id"];

    if (exactMatch) {
      matchedId = exactMatch._id;
      await ctx.db.patch(exactMatch._id, {
        status: "paid",
        paidAmount: args.amount,
        transactionReference: args.transactionReference,
        novacChannel: args.channel ?? "banktransfer",
        novacDomain: args.domain ?? "test",
        paidAt: Date.now(),
        ...(isSlotOpen(exactMatch)
          ? {
              isOpenSlot: false,
              ...(senderName ? { roommateName: senderName } : {}),
            }
          : {}),
      });
    } else {
      matchedId = await ctx.db.insert("contributions", {
        potId: pot._id,
        potSlug: pot.slug,
        roommateName: senderName || "Bank Transfer Contributor",
        isOpenSlot: false,
        expectedAmount: args.amount,
        paidAmount: args.amount,
        status: "paid",
        transactionReference: args.transactionReference,
        novacChannel: args.channel ?? "banktransfer",
        novacDomain: args.domain ?? "test",
        paidAt: Date.now(),
      });
    }

    const newCollected =
      allContribs.reduce((sum, item) => {
        if (exactMatch && item._id === exactMatch._id) return sum + args.amount;
        return item.status === "paid" ? sum + item.paidAmount : sum;
      }, 0) + (exactMatch ? 0 : args.amount);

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
      contributionId: matchedId,
    };
  },
});

export const prepareFulfillmentRetry = mutation({
  args: {
    potId: v.id("pots"),
  },
  returns: v.object({
    potId: v.id("pots"),
    slug: v.string(),
  }),
  handler: async (ctx, args) => {
    const pot = await ctx.db.get(args.potId);
    if (!pot) throw new Error("Pot not found");
    if (pot.status === "fulfilled") {
      throw new Error("This pot has already been fulfilled.");
    }
    if (pot.status === "refunding" || pot.status === "refunded") {
      throw new Error("Cannot retry a refunded pot.");
    }
    if (pot.status === "fulfilling") {
      throw new Error("Fulfillment is already in progress for this pot.");
    }
    if (pot.collectedAmount < pot.targetAmount) {
      throw new Error("Pot has not reached 100% funding yet.");
    }

    await ctx.db.patch(args.potId, {
      status: "fulfilling",
    });

    return { potId: pot._id, slug: pot.slug };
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
      args.fulfillment.status === "failed"
        ? "failed"
        : args.fulfillment.status === "pending"
          ? "fulfilling"
          : "fulfilled";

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

const reminderDocValidator = v.object({
  _id: v.id("paymentReminders"),
  _creationTime: v.number(),
  potId: v.id("pots"),
  potSlug: v.string(),
  potTitle: v.string(),
  contributionId: v.optional(v.id("contributions")),
  targetUserId: v.optional(v.string()),
  targetEmail: v.optional(v.string()),
  targetName: v.string(),
  amountDue: v.number(),
  sentByUserId: v.string(),
  sentByName: v.string(),
  channel: v.union(
    v.literal("in_app"),
    v.literal("whatsapp"),
    v.literal("copy"),
  ),
  message: v.string(),
  createdAt: v.number(),
});

export const recordPaymentReminder = mutation({
  args: {
    potId: v.id("pots"),
    contributionIds: v.array(v.id("contributions")),
    sentByUserId: v.string(),
    sentByName: v.string(),
    channel: v.union(
      v.literal("in_app"),
      v.literal("whatsapp"),
      v.literal("copy"),
    ),
    message: v.string(),
  },
  returns: v.object({
    remindedCount: v.number(),
    remindedNames: v.array(v.string()),
  }),
  handler: async (ctx, args) => {
    const pot = await ctx.db.get(args.potId);
    if (!pot) throw new Error("Pot not found.");
    if (pot.status !== "collecting") {
      throw new Error("Reminders can only be sent for active collecting pots.");
    }

    const now = Date.now();
    const remindedNames: string[] = [];

    for (const contribId of args.contributionIds) {
      const contrib = await ctx.db.get(contribId);
      if (!contrib || contrib.potId !== args.potId) continue;
      if (contrib.status === "paid" || contrib.status === "refunded") continue;

      await ctx.db.patch(contrib._id, {
        lastRemindedAt: now,
        reminderCount: (contrib.reminderCount ?? 0) + 1,
      });

      await ctx.db.insert("paymentReminders", {
        potId: pot._id,
        potSlug: pot.slug,
        potTitle: pot.title,
        contributionId: contrib._id,
        ...(contrib.claimedByUserId
          ? { targetUserId: contrib.claimedByUserId }
          : {}),
        ...(contrib.roommateEmail
          ? { targetEmail: contrib.roommateEmail.toLowerCase() }
          : {}),
        targetName: contrib.roommateName,
        amountDue: contrib.expectedAmount,
        sentByUserId: args.sentByUserId,
        sentByName: args.sentByName,
        channel: args.channel,
        message: args.message,
        createdAt: now,
      });

      remindedNames.push(contrib.roommateName);
    }

    return {
      remindedCount: remindedNames.length,
      remindedNames,
    };
  },
});

export const listRemindersByPot = query({
  args: {
    potId: v.id("pots"),
    limit: v.optional(v.number()),
  },
  returns: v.array(reminderDocValidator),
  handler: async (ctx, args) => {
    const cap = Math.min(Math.max(args.limit ?? 20, 1), 50);
    return await ctx.db
      .query("paymentReminders")
      .withIndex("by_potId", (q) => q.eq("potId", args.potId))
      .order("desc")
      .take(cap);
  },
});

export const listPendingForUser = query({
  args: {
    userId: v.string(),
    email: v.optional(v.string()),
  },
  returns: v.array(
    v.object({
      contributionId: v.id("contributions"),
      potId: v.id("pots"),
      potSlug: v.string(),
      potTitle: v.string(),
      householdName: v.optional(v.string()),
      organizerName: v.string(),
      expectedAmount: v.number(),
      status: contributionStatusValidator,
      lastRemindedAt: v.optional(v.number()),
      reminderCount: v.number(),
      latestReminderMessage: v.optional(v.string()),
      latestReminderSender: v.optional(v.string()),
    }),
  ),
  handler: async (ctx, args) => {
    const byUser = args.userId
      ? await ctx.db
          .query("contributions")
          .withIndex("by_claimedByUserId", (q) =>
            q.eq("claimedByUserId", args.userId),
          )
          .take(60)
      : [];

    const normalizedEmail = args.email?.trim().toLowerCase() ?? "";
    const byEmail = normalizedEmail
      ? await ctx.db
          .query("contributions")
          .withIndex("by_roommateEmail", (q) =>
            q.eq("roommateEmail", normalizedEmail),
          )
          .take(60)
      : [];

    const seen = new Set<string>();
    const combined = [];
    for (const c of [...byUser, ...byEmail]) {
      const key = String(c._id);
      if (seen.has(key)) continue;
      seen.add(key);
      if (c.status === "paid" || c.status === "refunded") continue;
      combined.push(c);
    }

    const items = [];
    for (const c of combined) {
      const pot = await ctx.db.get(c.potId);
      if (!pot || pot.status !== "collecting" || pot.archivedAt !== undefined) {
        continue;
      }

      const potReminders = await ctx.db
        .query("paymentReminders")
        .withIndex("by_potId", (q) => q.eq("potId", pot._id))
        .order("desc")
        .take(15);

      const latestReminder = potReminders.find(
        (r) =>
          r.contributionId === c._id ||
          (Boolean(args.userId) && r.targetUserId === args.userId) ||
          (Boolean(normalizedEmail) &&
            r.targetEmail?.toLowerCase() === normalizedEmail),
      );

      items.push({
        contributionId: c._id,
        potId: pot._id,
        potSlug: pot.slug,
        potTitle: pot.title,
        ...(pot.householdName ? { householdName: pot.householdName } : {}),
        organizerName: pot.creatorName,
        expectedAmount: c.expectedAmount,
        status: c.status,
        ...(c.lastRemindedAt ? { lastRemindedAt: c.lastRemindedAt } : {}),
        reminderCount: c.reminderCount ?? 0,
        ...(latestReminder ? { latestReminderMessage: latestReminder.message } : {}),
        ...(latestReminder ? { latestReminderSender: latestReminder.sentByName } : {}),
      });
    }

    items.sort((a, b) => (b.lastRemindedAt ?? 0) - (a.lastRemindedAt ?? 0));
    return items;
  },
});

export const setPotArchived = mutation({
  args: {
    potId: v.id("pots"),
    archived: v.boolean(),
    actorUserId: v.string(),
    actorEmail: v.string(),
  },
  returns: v.object({
    archivedAt: v.union(v.number(), v.null()),
    slug: v.string(),
    title: v.string(),
  }),
  handler: async (ctx, args) => {
    const pot = await ctx.db.get(args.potId);
    if (!pot) throw new Error("Pot not found.");

    const normalizedEmail = args.actorEmail.trim().toLowerCase();
    const isOrganizer =
      (Boolean(pot.creatorUserId) && pot.creatorUserId === args.actorUserId) ||
      (Boolean(normalizedEmail) &&
        pot.creatorEmail.toLowerCase() === normalizedEmail);

    if (!isOrganizer) {
      throw new Error("Only the pot organizer can archive or restore this pot.");
    }

    if (args.archived) {
      if (pot.status === "fulfilling" || pot.status === "refunding") {
        throw new Error(
          "Cannot archive a pot while settlement or refunds are in progress.",
        );
      }

      if (pot.status === "collecting") {
        if (pot.collectedAmount > 0) {
          throw new Error(
            "Cannot archive a collecting pot with paid funds. Complete funding or cancel and refund everyone first.",
          );
        }

        const contribs = await ctx.db
          .query("contributions")
          .withIndex("by_potId", (q) => q.eq("potId", pot._id))
          .take(100);

        if (contribs.some((c) => c.status === "paid" || c.paidAmount > 0)) {
          throw new Error(
            "Cannot archive a collecting pot with paid funds. Complete funding or cancel and refund everyone first.",
          );
        }
        if (contribs.some((c) => c.status === "initiated")) {
          throw new Error(
            "A roommate currently has an in-progress checkout. Wait for it to settle before archiving.",
          );
        }
      }
    }

    const archivedAt = args.archived ? Date.now() : null;
    await ctx.db.patch(pot._id, {
      archivedAt: archivedAt ?? undefined,
    });

    return {
      archivedAt,
      slug: pot.slug,
      title: pot.title,
    };
  },
});

export const deletePot = mutation({
  args: {
    potId: v.id("pots"),
    actorUserId: v.string(),
    actorEmail: v.string(),
  },
  returns: v.object({
    deleted: v.boolean(),
    slug: v.string(),
    title: v.string(),
  }),
  handler: async (ctx, args) => {
    const pot = await ctx.db.get(args.potId);
    if (!pot) throw new Error("Pot not found.");

    const normalizedEmail = args.actorEmail.trim().toLowerCase();
    const isOrganizer =
      (Boolean(pot.creatorUserId) && pot.creatorUserId === args.actorUserId) ||
      (Boolean(normalizedEmail) &&
        pot.creatorEmail.toLowerCase() === normalizedEmail);

    if (!isOrganizer) {
      throw new Error("Only the pot organizer can delete this pot.");
    }

    if (pot.status === "fulfilling" || pot.status === "refunding") {
      throw new Error(
        "Cannot delete a pot while settlement or refunds are in progress.",
      );
    }

    if (pot.status === "fulfilled" || pot.status === "refunded") {
      throw new Error(
        "Settled and refunded pots cannot be permanently deleted so receipts and tokens stay intact. Archive this pot instead.",
      );
    }

    if (pot.collectedAmount > 0) {
      throw new Error(
        "Cannot delete a pot that has collected funds. Use Cancel Pot & Refund Everyone instead.",
      );
    }

    const contribs = await ctx.db
      .query("contributions")
      .withIndex("by_potId", (q) => q.eq("potId", pot._id))
      .take(100);

    if (contribs.some((c) => c.status === "paid" || c.paidAmount > 0)) {
      throw new Error(
        "Cannot delete a pot with paid contributions. Use Cancel Pot & Refund Everyone instead.",
      );
    }

    if (contribs.some((c) => c.status === "initiated")) {
      throw new Error(
        "A roommate currently has an in-progress checkout. Wait for it to finish or cancel and refund instead.",
      );
    }

    if (pot.virtualAccount) {
      throw new Error(
        "This pot already has a dedicated bank transfer account. Archive it instead so any late bank transfers can still be tracked.",
      );
    }

    const reminders = await ctx.db
      .query("paymentReminders")
      .withIndex("by_potId", (q) => q.eq("potId", pot._id))
      .take(200);

    for (const reminder of reminders) {
      await ctx.db.delete(reminder._id);
    }

    for (const contrib of contribs) {
      await ctx.db.delete(contrib._id);
    }

    await ctx.db.delete(pot._id);

    return {
      deleted: true,
      slug: pot.slug,
      title: pot.title,
    };
  },
});
