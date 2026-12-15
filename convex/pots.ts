import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import {
  contributionStatusValidator,
  potCategoryValidator,
  potStatusValidator,
} from "./schema";
import {
  isIdentityMatch,
  maskIdentifier,
  normalizeEmail,
  requireServerAuth,
  resolveVerifiedViewer,
} from "./lib/auth";

const REMINDER_COOLDOWN_MS = 60 * 1000;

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

const viewerPotDocValidator = v.object({
  _id: v.id("pots"),
  _creationTime: v.number(),
  slug: v.string(),
  title: v.string(),
  hostelOrArea: v.optional(v.string()),
  householdId: v.optional(v.id("households")),
  householdSlug: v.optional(v.string()),
  householdName: v.optional(v.string()),
  category: potCategoryValidator,
  creatorName: v.string(),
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

const viewerContributionValidator = v.object({
  _id: v.id("contributions"),
  _creationTime: v.number(),
  potId: v.id("pots"),
  potSlug: v.string(),
  roommateName: v.string(),
  roommateEmail: v.optional(v.string()),
  roommatePhone: v.optional(v.string()),
  isOpenSlot: v.boolean(),
  isCurrentUser: v.boolean(),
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

const potSummaryCardValidator = v.object({
  pot: v.object({
    _id: v.id("pots"),
    slug: v.string(),
    title: v.string(),
    category: potCategoryValidator,
    creatorName: v.string(),
    householdName: v.optional(v.string()),
    targetAmount: v.number(),
    collectedAmount: v.number(),
    currency: v.literal("NGN"),
    status: potStatusValidator,
    archivedAt: v.optional(v.number()),
    createdAt: v.number(),
  }),
  paidCount: v.number(),
  totalContributors: v.number(),
  openSlotsCount: v.number(),
  isViewerPot: v.boolean(),
});

function isContributionOpen(c: Doc<"contributions">): boolean {
  return (
    c.status !== "paid" &&
    (c.isOpenSlot === true || (!c.claimedByUserId && !c.roommateEmail))
  );
}

function buildSummaryCard(
  pot: Doc<"pots">,
  contribs: Doc<"contributions">[],
  isViewerPot: boolean,
) {
  const paidCount = contribs.filter((c) => c.status === "paid").length;
  const openSlotsCount = contribs.filter((c) => isContributionOpen(c)).length;

  return {
    pot: {
      _id: pot._id,
      slug: pot.slug,
      title: pot.title,
      category: pot.category,
      creatorName: pot.creatorName,
      ...(pot.householdName ? { householdName: pot.householdName } : {}),
      targetAmount: pot.targetAmount,
      collectedAmount: pot.collectedAmount,
      currency: pot.currency,
      status: pot.status,
      ...(pot.archivedAt !== undefined ? { archivedAt: pot.archivedAt } : {}),
      createdAt: pot.createdAt,
    },
    paidCount,
    totalContributors: contribs.length,
    openSlotsCount,
    isViewerPot,
  };
}

/**
 * Redacted public pot directory query. Strips emails, meter/account/phone
 * numbers, virtual accounts, tokens, and participant IDs.
 */
export const listPublic = query({
  args: {
    viewerToken: v.optional(v.string()),
    limit: v.optional(v.number()),
    includeArchived: v.optional(v.boolean()),
  },
  returns: v.array(potSummaryCardValidator),
  handler: async (ctx, args) => {
    const viewer = await resolveVerifiedViewer(ctx, args.viewerToken);
    const cap = Math.min(Math.max(args.limit ?? 20, 1), 50);
    const includeArchived = args.includeArchived ?? false;

    const matchedPots: Doc<"pots">[] = [];
    for await (const pot of ctx.db
      .query("pots")
      .withIndex("by_createdAt")
      .order("desc")) {
      if (!includeArchived && pot.archivedAt !== undefined) continue;
      matchedPots.push(pot);
      if (matchedPots.length >= cap) break;
    }

    const results = [];
    for (const pot of matchedPots) {
      const contribs = await ctx.db
        .query("contributions")
        .withIndex("by_potId", (q) => q.eq("potId", pot._id))
        .take(50);

      const isViewerPot =
        isIdentityMatch(viewer, {
          userId: pot.creatorUserId,
          email: pot.creatorEmail,
        }) ||
        contribs.some((c) =>
          isIdentityMatch(viewer, {
            userId: c.claimedByUserId,
            email: c.roommateEmail,
          }),
        );

      results.push(buildSummaryCard(pot, contribs, isViewerPot));
    }

    return results;
  },
});

/**
 * Indexed viewer-scoped pot list for Dashboard, Account, and "My Pots".
 * Uses dedicated creator & contribution indexes so a user's pots never vanish
 * when the platform grows past 50 global pots.
 */
export const listForViewer = query({
  args: {
    viewerToken: v.optional(v.string()),
    includeArchived: v.optional(v.boolean()),
  },
  returns: v.array(potSummaryCardValidator),
  handler: async (ctx, args) => {
    const viewer = await resolveVerifiedViewer(ctx, args.viewerToken);
    if (!viewer) return [];

    const includeArchived = args.includeArchived ?? false;
    const viewerEmail = normalizeEmail(viewer.email);
    const potMap = new Map<string, Doc<"pots">>();

    const createdByUser = await ctx.db
      .query("pots")
      .withIndex("by_creatorUserId", (q) => q.eq("creatorUserId", viewer.userId))
      .take(150);
    for (const pot of createdByUser) {
      potMap.set(String(pot._id), pot);
    }

    if (viewerEmail) {
      const createdByEmail = await ctx.db
        .query("pots")
        .withIndex("by_creatorEmail", (q) => q.eq("creatorEmail", viewerEmail))
        .take(150);
      for (const pot of createdByEmail) {
        potMap.set(String(pot._id), pot);
      }
    }

    const joinedByUser = await ctx.db
      .query("contributions")
      .withIndex("by_claimedByUserId", (q) =>
        q.eq("claimedByUserId", viewer.userId),
      )
      .take(150);

    const joinedByEmail = viewerEmail
      ? await ctx.db
          .query("contributions")
          .withIndex("by_roommateEmail", (q) =>
            q.eq("roommateEmail", viewerEmail),
          )
          .take(150)
      : [];

    const extraPotIds = new Set<Id<"pots">>();
    for (const c of [...joinedByUser, ...joinedByEmail]) {
      if (!potMap.has(String(c.potId))) {
        extraPotIds.add(c.potId);
      }
    }

    for (const potId of extraPotIds) {
      const pot = await ctx.db.get(potId);
      if (pot) potMap.set(String(pot._id), pot);
    }

    const viewerPots = Array.from(potMap.values())
      .filter((pot) => includeArchived || pot.archivedAt === undefined)
      .sort((a, b) => b.createdAt - a.createdAt);

    const results = [];
    for (const pot of viewerPots) {
      const contribs = await ctx.db
        .query("contributions")
        .withIndex("by_potId", (q) => q.eq("potId", pot._id))
        .take(50);
      results.push(buildSummaryCard(pot, contribs, true));
    }

    return results;
  },
});

/**
 * Viewer-facing pot detail query with PII and sensitive field redaction:
 * - Never exposes creatorEmail to clients.
 * - Masks meterNumber/phoneNumber/accountNumber for signed-out visitors.
 * - Exposes virtualAccount and fulfillment.token only to verified signed-in users.
 * - Exposes roommateEmail/roommatePhone only to the organizer or the slot owner.
 */
export const getBySlug = query({
  args: {
    slug: v.string(),
    viewerToken: v.optional(v.string()),
  },
  returns: v.union(
    v.null(),
    v.object({
      pot: viewerPotDocValidator,
      contributions: v.array(viewerContributionValidator),
      viewerRole: v.object({
        isSignedIn: v.boolean(),
        isOrganizer: v.boolean(),
        isParticipant: v.boolean(),
      }),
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

    const viewer = await resolveVerifiedViewer(ctx, args.viewerToken);
    const isSignedIn = viewer !== null;
    const isOrganizer = isIdentityMatch(viewer, {
      userId: pot.creatorUserId,
      email: pot.creatorEmail,
    });
    const isParticipant = contributions.some((c) =>
      isIdentityMatch(viewer, {
        userId: c.claimedByUserId,
        email: c.roommateEmail,
      }),
    );

    const sanitizedElectricity = pot.electricityDetails
      ? {
          ...pot.electricityDetails,
          meterNumber: isSignedIn
            ? pot.electricityDetails.meterNumber
            : maskIdentifier(pot.electricityDetails.meterNumber),
        }
      : undefined;

    const sanitizedData = pot.dataDetails
      ? {
          ...pot.dataDetails,
          phoneNumber: isSignedIn
            ? pot.dataDetails.phoneNumber
            : maskIdentifier(pot.dataDetails.phoneNumber),
        }
      : undefined;

    const sanitizedPayout = pot.payoutDetails
      ? {
          ...pot.payoutDetails,
          accountNumber: isSignedIn
            ? pot.payoutDetails.accountNumber
            : maskIdentifier(pot.payoutDetails.accountNumber),
        }
      : undefined;

    const sanitizedFulfillment = pot.fulfillment
      ? {
          reference: pot.fulfillment.reference,
          status: pot.fulfillment.status,
          ...(isSignedIn && pot.fulfillment.token
            ? { token: pot.fulfillment.token }
            : {}),
          ...(pot.fulfillment.units ? { units: pot.fulfillment.units } : {}),
          ...(pot.fulfillment.providerMessage
            ? { providerMessage: pot.fulfillment.providerMessage }
            : {}),
          completedAt: pot.fulfillment.completedAt,
          mode: pot.fulfillment.mode,
        }
      : undefined;

    const viewerPot = {
      _id: pot._id,
      _creationTime: pot._creationTime,
      slug: pot.slug,
      title: pot.title,
      ...(pot.hostelOrArea ? { hostelOrArea: pot.hostelOrArea } : {}),
      ...(pot.householdId ? { householdId: pot.householdId } : {}),
      ...(pot.householdSlug ? { householdSlug: pot.householdSlug } : {}),
      ...(pot.householdName ? { householdName: pot.householdName } : {}),
      category: pot.category,
      creatorName: pot.creatorName,
      targetAmount: pot.targetAmount,
      collectedAmount: pot.collectedAmount,
      currency: pot.currency,
      status: pot.status,
      splitMode: pot.splitMode,
      ...(sanitizedElectricity
        ? { electricityDetails: sanitizedElectricity }
        : {}),
      ...(sanitizedData ? { dataDetails: sanitizedData } : {}),
      ...(sanitizedPayout ? { payoutDetails: sanitizedPayout } : {}),
      ...(isSignedIn && pot.virtualAccount
        ? { virtualAccount: pot.virtualAccount }
        : {}),
      ...(sanitizedFulfillment ? { fulfillment: sanitizedFulfillment } : {}),
      ...(pot.archivedAt !== undefined ? { archivedAt: pot.archivedAt } : {}),
      createdAt: pot.createdAt,
    };

    const viewerContributions = contributions.map((c) => {
      const open = isContributionOpen(c);
      const isCurrentUser =
        !open &&
        isIdentityMatch(viewer, {
          userId: c.claimedByUserId,
          email: c.roommateEmail,
        });
      const canViewContact = isOrganizer || isCurrentUser;

      return {
        _id: c._id,
        _creationTime: c._creationTime,
        potId: c.potId,
        potSlug: c.potSlug,
        roommateName: c.roommateName,
        ...(canViewContact && c.roommateEmail
          ? { roommateEmail: c.roommateEmail }
          : {}),
        ...(canViewContact && c.roommatePhone
          ? { roommatePhone: c.roommatePhone }
          : {}),
        isOpenSlot: open,
        isCurrentUser,
        expectedAmount: c.expectedAmount,
        paidAmount: c.paidAmount,
        status: c.status,
        ...(c.transactionReference
          ? { transactionReference: c.transactionReference }
          : {}),
        ...(c.novacChannel ? { novacChannel: c.novacChannel } : {}),
        ...(c.novacDomain ? { novacDomain: c.novacDomain } : {}),
        ...(c.refundReference ? { refundReference: c.refundReference } : {}),
        ...(c.paidAt !== undefined ? { paidAt: c.paidAt } : {}),
        ...(c.lastRemindedAt !== undefined
          ? { lastRemindedAt: c.lastRemindedAt }
          : {}),
        ...(c.reminderCount !== undefined
          ? { reminderCount: c.reminderCount }
          : {}),
      };
    });

    return {
      pot: viewerPot,
      contributions: viewerContributions,
      viewerRole: {
        isSignedIn,
        isOrganizer,
        isParticipant,
      },
    };
  },
});

/** Server-only unredacted lookup for Next.js API routes & fulfillment. */
export const getBySlugServer = query({
  args: {
    serverToken: v.string(),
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
    await requireServerAuth(args.serverToken);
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

/**
 * Server-only lookup by Novac transactionReference.
 * Checks `paymentAttempts` first (so re-clicking Pay never drops earlier
 * checkout tabs/webhooks), then falls back to `contributions`.
 */
export const getContributionByReference = query({
  args: {
    serverToken: v.string(),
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
    await requireServerAuth(args.serverToken);

    const attempt = await ctx.db
      .query("paymentAttempts")
      .withIndex("by_transactionReference", (q) =>
        q.eq("transactionReference", args.transactionReference),
      )
      .first();

    let contribution: Doc<"contributions"> | null = null;
    if (attempt) {
      contribution = await ctx.db.get(attempt.contributionId);
    }

    if (!contribution) {
      contribution = await ctx.db
        .query("contributions")
        .withIndex("by_transactionReference", (q) =>
          q.eq("transactionReference", args.transactionReference),
        )
        .first();
    }

    if (!contribution) return null;

    const pot = await ctx.db.get(contribution.potId);
    if (!pot) return null;

    return { contribution, pot };
  },
});

export const getByVirtualAccount = query({
  args: {
    serverToken: v.string(),
    accountNumber: v.optional(v.string()),
    reference: v.optional(v.string()),
  },
  returns: v.union(v.null(), potDocValidator),
  handler: async (ctx, args) => {
    await requireServerAuth(args.serverToken);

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
    serverToken: v.string(),
    reference: v.string(),
  },
  returns: v.union(v.null(), potDocValidator),
  handler: async (ctx, args) => {
    await requireServerAuth(args.serverToken);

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
    serverToken: v.string(),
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
    await requireServerAuth(args.serverToken);

    const normalizedSlug = args.slug.trim();
    const existingSlug = await ctx.db
      .query("pots")
      .withIndex("by_slug", (q) => q.eq("slug", normalizedSlug))
      .first();
    if (existingSlug) {
      throw new Error("SLUG_COLLISION");
    }

    if (args.targetAmount < 100) {
      throw new Error("Target amount must be at least NGN 100.");
    }
    if (args.roommates.length < 1 || args.roommates.length > 25) {
      throw new Error("Between 1 and 25 roommate contributors are required.");
    }

    const shareTotal = args.roommates.reduce(
      (sum, mate) => sum + mate.expectedAmount,
      0,
    );
    if (shareTotal !== args.targetAmount) {
      throw new Error("Roommate shares must equal the target amount.");
    }

    const allowedClaimedUserIds = new Set<string>();
    if (args.creatorUserId) allowedClaimedUserIds.add(args.creatorUserId);

    if (args.householdId) {
      const household = await ctx.db.get(args.householdId);
      if (!household) {
        throw new Error("Linked household not found.");
      }
      const members = await ctx.db
        .query("householdMembers")
        .withIndex("by_householdId", (q) =>
          q.eq("householdId", args.householdId!),
        )
        .take(100);
      const actor = {
        userId: args.creatorUserId,
        email: args.creatorEmail,
      };
      const isMember =
        isIdentityMatch(actor, {
          userId: household.creatorUserId,
          email: household.creatorEmail,
        }) ||
        members.some((m) =>
          isIdentityMatch(actor, { userId: m.userId, email: m.email }),
        );
      if (!isMember) {
        throw new Error(
          "You must be a member of this household to link a pot to it.",
        );
      }
      for (const m of members) {
        if (m.userId) allowedClaimedUserIds.add(m.userId);
      }
    }

    const normalizedCreatorEmail = normalizeEmail(args.creatorEmail);

    const potId = await ctx.db.insert("pots", {
      slug: normalizedSlug,
      title: args.title,
      ...(args.hostelOrArea ? { hostelOrArea: args.hostelOrArea } : {}),
      ...(args.householdId ? { householdId: args.householdId } : {}),
      ...(args.householdSlug ? { householdSlug: args.householdSlug } : {}),
      ...(args.householdName ? { householdName: args.householdName } : {}),
      category: args.category,
      ...(args.creatorUserId ? { creatorUserId: args.creatorUserId } : {}),
      creatorName: args.creatorName,
      creatorEmail: normalizedCreatorEmail,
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
      const safeClaimedByUserId =
        mate.claimedByUserId && allowedClaimedUserIds.has(mate.claimedByUserId)
          ? mate.claimedByUserId
          : undefined;
      const cleanEmail = normalizeEmail(mate.email);
      const isOpenSlot =
        mate.isOpenSlot !== undefined
          ? mate.isOpenSlot
          : !safeClaimedByUserId && !cleanEmail;

      await ctx.db.insert("contributions", {
        potId,
        potSlug: normalizedSlug,
        roommateName: mate.name,
        ...(cleanEmail ? { roommateEmail: cleanEmail } : {}),
        ...(mate.phone ? { roommatePhone: mate.phone } : {}),
        ...(safeClaimedByUserId ? { claimedByUserId: safeClaimedByUserId } : {}),
        isOpenSlot,
        expectedAmount: mate.expectedAmount,
        paidAmount: 0,
        status: "unpaid",
      });
    }

    return { potId, slug: normalizedSlug };
  },
});

export const attachVirtualAccount = mutation({
  args: {
    serverToken: v.string(),
    potId: v.id("pots"),
    virtualAccount: virtualAccountValidator,
  },
  returns: virtualAccountValidator,
  handler: async (ctx, args) => {
    await requireServerAuth(args.serverToken);

    const pot = await ctx.db.get(args.potId);
    if (!pot) throw new Error("Pot not found");
    if (pot.virtualAccount) {
      return pot.virtualAccount;
    }
    if (pot.status !== "collecting" || pot.archivedAt !== undefined) {
      throw new Error(
        "Virtual accounts can only be attached to active collecting pots.",
      );
    }

    await ctx.db.patch(args.potId, {
      virtualAccount: args.virtualAccount,
    });
    return args.virtualAccount;
  },
});

export const claimContributionSlot = mutation({
  args: {
    serverToken: v.string(),
    contributionId: v.id("contributions"),
    userId: v.string(),
    userName: v.string(),
    userEmail: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireServerAuth(args.serverToken);

    const contribution = await ctx.db.get(args.contributionId);
    if (!contribution) throw new Error("Contribution not found");

    const pot = await ctx.db.get(contribution.potId);
    if (!pot) throw new Error("Pot not found");
    if (pot.status !== "collecting" || pot.archivedAt !== undefined) {
      throw new Error(
        pot.archivedAt !== undefined
          ? "This pot is archived and cannot be modified."
          : `Pot is currently ${pot.status} and cannot be modified.`,
      );
    }
    if (contribution.status === "paid") {
      throw new Error("This share has already been paid.");
    }

    const normalizedEmail = normalizeEmail(args.userEmail);
    const isAlreadyOwnedByUser = isIdentityMatch(
      { userId: args.userId, email: normalizedEmail },
      { userId: contribution.claimedByUserId, email: contribution.roommateEmail },
    );
    const isOpen = isContributionOpen(contribution);

    if (!isOpen && !isAlreadyOwnedByUser) {
      throw new Error(
        "This share slot has already been claimed by another roommate.",
      );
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
    serverToken: v.string(),
    contributionId: v.id("contributions"),
    userId: v.string(),
    userEmail: v.string(),
    fallbackLabel: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireServerAuth(args.serverToken);

    const contribution = await ctx.db.get(args.contributionId);
    if (!contribution) throw new Error("Contribution not found");

    const pot = await ctx.db.get(contribution.potId);
    if (!pot) throw new Error("Pot not found");
    if (pot.status !== "collecting" || pot.archivedAt !== undefined) {
      throw new Error("Only active collecting pots can release share slots.");
    }
    if (contribution.status === "paid") {
      throw new Error("Cannot release a share that has already been paid.");
    }

    const actor = { userId: args.userId, email: args.userEmail };
    const isOrganizer = isIdentityMatch(actor, {
      userId: pot.creatorUserId,
      email: pot.creatorEmail,
    });
    const isOwner = isIdentityMatch(actor, {
      userId: contribution.claimedByUserId,
      email: contribution.roommateEmail,
    });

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
    serverToken: v.string(),
    contributionId: v.id("contributions"),
    transactionReference: v.string(),
    claimerUserId: v.optional(v.string()),
    claimerName: v.optional(v.string()),
    claimerEmail: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireServerAuth(args.serverToken);

    const contribution = await ctx.db.get(args.contributionId);
    if (!contribution) throw new Error("Contribution not found");
    if (contribution.status === "paid") {
      throw new Error("This share has already been paid.");
    }

    const pot = await ctx.db.get(contribution.potId);
    if (!pot) throw new Error("Pot not found");
    if (pot.status !== "collecting" || pot.archivedAt !== undefined) {
      throw new Error(
        pot.archivedAt !== undefined
          ? "Archived pots cannot accept payments."
          : `Pot is currently ${pot.status} and cannot accept payments.`,
      );
    }

    const normalizedEmail = normalizeEmail(args.claimerEmail);
    const isOpen = isContributionOpen(contribution);

    if (args.claimerUserId) {
      const actor = { userId: args.claimerUserId, email: normalizedEmail };
      const isOrganizer = isIdentityMatch(actor, {
        userId: pot.creatorUserId,
        email: pot.creatorEmail,
      });
      const isOwner = isIdentityMatch(actor, {
        userId: contribution.claimedByUserId,
        email: contribution.roommateEmail,
      });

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
        normalizeEmail(contribution.roommateEmail) === normalizedEmail;
      if (emailMatches) {
        patchData.claimedByUserId = args.claimerUserId;
        patchData.isOpenSlot = false;
      }
    }

    await ctx.db.patch(args.contributionId, patchData);

    // Record attempt so re-clicking Pay never drops earlier checkout references
    const existingAttempt = await ctx.db
      .query("paymentAttempts")
      .withIndex("by_transactionReference", (q) =>
        q.eq("transactionReference", args.transactionReference),
      )
      .first();

    if (!existingAttempt) {
      await ctx.db.insert("paymentAttempts", {
        potId: pot._id,
        potSlug: pot.slug,
        contributionId: contribution._id,
        transactionReference: args.transactionReference,
        amount: contribution.expectedAmount,
        status: "initiated",
        createdAt: Date.now(),
      });
    }

    return null;
  },
});

/**
 * Idempotently records a server-verified Novac payment and atomically checks
 * whether the pot has reached 100% funding and should trigger auto-fulfillment.
 * Guards against late payments arriving after a pot is refunded/fulfilled.
 */
export const recordVerifiedPayment = mutation({
  args: {
    serverToken: v.string(),
    transactionReference: v.string(),
    amount: v.number(),
    channel: v.optional(v.string()),
    domain: v.optional(v.string()),
  },
  returns: v.object({
    alreadyProcessed: v.boolean(),
    latePayment: v.boolean(),
    shouldFulfill: v.boolean(),
    potId: v.id("pots"),
    potSlug: v.string(),
    potStatus: potStatusValidator,
    collectedAmount: v.number(),
    targetAmount: v.number(),
  }),
  handler: async (ctx, args) => {
    await requireServerAuth(args.serverToken);

    const attempt = await ctx.db
      .query("paymentAttempts")
      .withIndex("by_transactionReference", (q) =>
        q.eq("transactionReference", args.transactionReference),
      )
      .first();

    let contribution: Doc<"contributions"> | null = null;
    if (attempt) {
      contribution = await ctx.db.get(attempt.contributionId);
    }
    if (!contribution) {
      contribution = await ctx.db
        .query("contributions")
        .withIndex("by_transactionReference", (q) =>
          q.eq("transactionReference", args.transactionReference),
        )
        .first();
    }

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
        latePayment: false,
        shouldFulfill: false,
        potId: pot._id,
        potSlug: pot.slug,
        potStatus: pot.status,
        collectedAmount: pot.collectedAmount,
        targetAmount: pot.targetAmount,
      };
    }

    // Never corrupt an already-settled, fulfilling, or refunded pot with a late payment
    if (pot.status !== "collecting") {
      return {
        alreadyProcessed: false,
        latePayment: true,
        shouldFulfill: false,
        potId: pot._id,
        potSlug: pot.slug,
        potStatus: pot.status,
        collectedAmount: pot.collectedAmount,
        targetAmount: pot.targetAmount,
      };
    }

    await ctx.db.patch(contribution._id, {
      status: "paid",
      paidAmount: args.amount,
      transactionReference: args.transactionReference,
      novacChannel: args.channel ?? "card",
      novacDomain: args.domain ?? "test",
      paidAt: Date.now(),
    });

    const contribAttempts = await ctx.db
      .query("paymentAttempts")
      .withIndex("by_contributionId", (q) =>
        q.eq("contributionId", contribution._id),
      )
      .take(30);

    for (const row of contribAttempts) {
      await ctx.db.patch(row._id, {
        status:
          row.transactionReference === args.transactionReference
            ? "paid"
            : "superseded",
      });
    }

    const allContribs = await ctx.db
      .query("contributions")
      .withIndex("by_potId", (q) => q.eq("potId", pot._id))
      .take(100);

    const newCollected = allContribs.reduce((sum, item) => {
      if (item._id === contribution._id) return sum + args.amount;
      return item.status === "paid" ? sum + item.paidAmount : sum;
    }, 0);

    const reachedGoal = newCollected >= pot.targetAmount;
    const nextStatus = reachedGoal ? ("fulfilling" as const) : pot.status;

    await ctx.db.patch(pot._id, {
      collectedAmount: newCollected,
      status: nextStatus,
    });

    return {
      alreadyProcessed: false,
      latePayment: false,
      shouldFulfill: reachedGoal,
      potId: pot._id,
      potSlug: pot.slug,
      potStatus: nextStatus,
      collectedAmount: newCollected,
      targetAmount: pot.targetAmount,
    };
  },
});

export const recordVirtualAccountDeposit = mutation({
  args: {
    serverToken: v.string(),
    potId: v.id("pots"),
    transactionReference: v.string(),
    amount: v.number(),
    originatorName: v.optional(v.string()),
    channel: v.optional(v.string()),
    domain: v.optional(v.string()),
  },
  returns: v.object({
    alreadyProcessed: v.boolean(),
    latePayment: v.boolean(),
    shouldFulfill: v.boolean(),
    potId: v.id("pots"),
    potSlug: v.string(),
    potStatus: potStatusValidator,
    collectedAmount: v.number(),
    targetAmount: v.number(),
    contributionId: v.optional(v.id("contributions")),
  }),
  handler: async (ctx, args) => {
    await requireServerAuth(args.serverToken);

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
        latePayment: false,
        shouldFulfill: false,
        potId: pot._id,
        potSlug: pot.slug,
        potStatus: pot.status,
        collectedAmount: pot.collectedAmount,
        targetAmount: pot.targetAmount,
        contributionId: existingByRef._id,
      };
    }

    if (pot.status !== "collecting") {
      return {
        alreadyProcessed: false,
        latePayment: true,
        shouldFulfill: false,
        potId: pot._id,
        potSlug: pot.slug,
        potStatus: pot.status,
        collectedAmount: pot.collectedAmount,
        targetAmount: pot.targetAmount,
      };
    }

    const allContribs = await ctx.db
      .query("contributions")
      .withIndex("by_potId", (q) => q.eq("potId", pot._id))
      .take(100);

    const unpaid = allContribs.filter(
      (c) => c.status !== "paid" && c.status !== "refunded",
    );

    const exactMatch =
      unpaid.find(
        (c) => isContributionOpen(c) && c.expectedAmount === args.amount,
      ) ?? unpaid.find((c) => c.expectedAmount === args.amount);

    const senderName = args.originatorName?.trim();
    let matchedId: Id<"contributions">;

    if (exactMatch) {
      matchedId = exactMatch._id;
      await ctx.db.patch(exactMatch._id, {
        status: "paid",
        paidAmount: args.amount,
        transactionReference: args.transactionReference,
        novacChannel: args.channel ?? "banktransfer",
        novacDomain: args.domain ?? "test",
        paidAt: Date.now(),
        ...(isContributionOpen(exactMatch)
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

    const reachedGoal = newCollected >= pot.targetAmount;
    const nextStatus = reachedGoal ? ("fulfilling" as const) : pot.status;

    await ctx.db.patch(pot._id, {
      collectedAmount: newCollected,
      status: nextStatus,
    });

    return {
      alreadyProcessed: false,
      latePayment: false,
      shouldFulfill: reachedGoal,
      potId: pot._id,
      potSlug: pot.slug,
      potStatus: nextStatus,
      collectedAmount: newCollected,
      targetAmount: pot.targetAmount,
      contributionId: matchedId,
    };
  },
});

export const prepareFulfillmentRetry = mutation({
  args: {
    serverToken: v.string(),
    potId: v.id("pots"),
  },
  returns: v.object({
    potId: v.id("pots"),
    slug: v.string(),
    existingFulfillmentRef: v.optional(v.string()),
  }),
  handler: async (ctx, args) => {
    await requireServerAuth(args.serverToken);

    const pot = await ctx.db.get(args.potId);
    if (!pot) throw new Error("Pot not found");
    if (pot.status === "fulfilled") {
      throw new Error("This pot has already been fulfilled.");
    }
    if (pot.status === "refunding" || pot.status === "refunded") {
      throw new Error("Cannot retry a refunded pot.");
    }
    if (pot.status === "fulfilling" && pot.fulfillment?.status === "pending") {
      throw new Error("Fulfillment is already processing with Novac.");
    }
    if (pot.collectedAmount < pot.targetAmount) {
      throw new Error("Pot has not reached 100% funding yet.");
    }

    await ctx.db.patch(args.potId, {
      status: "fulfilling",
    });

    return {
      potId: pot._id,
      slug: pot.slug,
      ...(pot.fulfillment?.reference
        ? { existingFulfillmentRef: pot.fulfillment.reference }
        : {}),
    };
  },
});

export const recordFulfillment = mutation({
  args: {
    serverToken: v.string(),
    potId: v.id("pots"),
    fulfillment: fulfillmentValidator,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireServerAuth(args.serverToken);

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

/**
 * Atomically transitions a pot to "refunding" and returns ONLY contributions
 * still in "paid" status. Blocks refunding fulfilled/fulfilling/refunded pots,
 * while safely allowing recovery of a partially-refunded "refunding" pot.
 */
export const markPotRefunding = mutation({
  args: {
    serverToken: v.string(),
    potId: v.id("pots"),
  },
  returns: v.array(contributionDocValidator),
  handler: async (ctx, args) => {
    await requireServerAuth(args.serverToken);

    const pot = await ctx.db.get(args.potId);
    if (!pot) throw new Error("Pot not found");
    if (pot.status === "fulfilled") {
      throw new Error("Cannot refund a pot that has already been fulfilled.");
    }
    if (pot.status === "fulfilling") {
      throw new Error(
        "Cannot refund while settlement is in progress. Wait for Novac to confirm or fail first.",
      );
    }
    if (pot.status === "refunded") {
      throw new Error("This pot has already been refunded.");
    }

    if (pot.status !== "refunding") {
      await ctx.db.patch(args.potId, { status: "refunding" });
    }

    const contribs = await ctx.db
      .query("contributions")
      .withIndex("by_potId", (q) => q.eq("potId", args.potId))
      .take(100);

    return contribs.filter((c) => c.status === "paid" && c.transactionReference);
  },
});

export const markContributionRefunded = mutation({
  args: {
    serverToken: v.string(),
    contributionId: v.id("contributions"),
    refundReference: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireServerAuth(args.serverToken);

    const contrib = await ctx.db.get(args.contributionId);
    if (!contrib) throw new Error("Contribution not found");
    if (contrib.status === "refunded") return null;

    await ctx.db.patch(args.contributionId, {
      status: "refunded",
      refundReference: args.refundReference,
    });

    const allContribs = await ctx.db
      .query("contributions")
      .withIndex("by_potId", (q) => q.eq("potId", contrib.potId))
      .take(100);

    const remainingPaid = allContribs.reduce((sum, item) => {
      if (item._id === contrib._id) return sum;
      return item.status === "paid" ? sum + item.paidAmount : sum;
    }, 0);

    await ctx.db.patch(contrib.potId, {
      collectedAmount: remainingPaid,
    });

    return null;
  },
});

export const finalizePotRefunded = mutation({
  args: {
    serverToken: v.string(),
    potId: v.id("pots"),
  },
  returns: v.object({
    finalized: v.boolean(),
    remainingPaidCount: v.number(),
  }),
  handler: async (ctx, args) => {
    await requireServerAuth(args.serverToken);

    const contribs = await ctx.db
      .query("contributions")
      .withIndex("by_potId", (q) => q.eq("potId", args.potId))
      .take(100);

    const remainingPaid = contribs.filter((c) => c.status === "paid");
    if (remainingPaid.length > 0) {
      const remainingAmount = remainingPaid.reduce(
        (sum, c) => sum + c.paidAmount,
        0,
      );
      await ctx.db.patch(args.potId, {
        status: "refunding",
        collectedAmount: remainingAmount,
      });
      return {
        finalized: false,
        remainingPaidCount: remainingPaid.length,
      };
    }

    await ctx.db.patch(args.potId, {
      status: "refunded",
      collectedAmount: 0,
    });
    return { finalized: true, remainingPaidCount: 0 };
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
    serverToken: v.string(),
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
    await requireServerAuth(args.serverToken);

    const pot = await ctx.db.get(args.potId);
    if (!pot) throw new Error("Pot not found.");
    if (pot.status !== "collecting" || pot.archivedAt !== undefined) {
      throw new Error("Reminders can only be sent for active collecting pots.");
    }

    const now = Date.now();
    const remindedNames: string[] = [];

    for (const contribId of args.contributionIds) {
      const contrib = await ctx.db.get(contribId);
      if (!contrib || contrib.potId !== args.potId) continue;
      if (contrib.status === "paid" || contrib.status === "refunded") continue;
      if (
        contrib.lastRemindedAt &&
        now - contrib.lastRemindedAt < REMINDER_COOLDOWN_MS
      ) {
        continue;
      }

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
          ? { targetEmail: normalizeEmail(contrib.roommateEmail) }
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

    if (remindedNames.length === 0) {
      throw new Error(
        "A reminder was already sent within the last minute. Please wait a moment before nudging again.",
      );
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
    viewerToken: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  returns: v.array(reminderDocValidator),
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

    const cap = Math.min(Math.max(args.limit ?? 20, 1), 50);
    return await ctx.db
      .query("paymentReminders")
      .withIndex("by_potId", (q) => q.eq("potId", args.potId))
      .order("desc")
      .take(cap);
  },
});

export const listPendingForViewer = query({
  args: {
    viewerToken: v.optional(v.string()),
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
    const viewer = await resolveVerifiedViewer(ctx, args.viewerToken);
    if (!viewer) return [];

    const byUser = await ctx.db
      .query("contributions")
      .withIndex("by_claimedByUserId", (q) =>
        q.eq("claimedByUserId", viewer.userId),
      )
      .take(60);

    const normalizedEmail = normalizeEmail(viewer.email);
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
          r.targetUserId === viewer.userId ||
          (Boolean(normalizedEmail) &&
            normalizeEmail(r.targetEmail) === normalizedEmail),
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
        ...(latestReminder
          ? { latestReminderMessage: latestReminder.message }
          : {}),
        ...(latestReminder
          ? { latestReminderSender: latestReminder.sentByName }
          : {}),
      });
    }

    items.sort((a, b) => (b.lastRemindedAt ?? 0) - (a.lastRemindedAt ?? 0));
    return items;
  },
});

export const setPotArchived = mutation({
  args: {
    serverToken: v.string(),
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
    await requireServerAuth(args.serverToken);

    const pot = await ctx.db.get(args.potId);
    if (!pot) throw new Error("Pot not found.");

    const isOrganizer = isIdentityMatch(
      { userId: args.actorUserId, email: args.actorEmail },
      { userId: pot.creatorUserId, email: pot.creatorEmail },
    );

    if (!isOrganizer) {
      throw new Error(
        "Only the pot organizer can archive or restore this pot.",
      );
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
    serverToken: v.string(),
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
    await requireServerAuth(args.serverToken);

    const pot = await ctx.db.get(args.potId);
    if (!pot) throw new Error("Pot not found.");

    const isOrganizer = isIdentityMatch(
      { userId: args.actorUserId, email: args.actorEmail },
      { userId: pot.creatorUserId, email: pot.creatorEmail },
    );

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

    const attempts = await ctx.db
      .query("paymentAttempts")
      .withIndex("by_potId", (q) => q.eq("potId", pot._id))
      .take(200);
    for (const attempt of attempts) {
      await ctx.db.delete(attempt._id);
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
