import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import {
  potCategoryValidator,
  potStatusValidator,
} from "./schema";

const householdDocValidator = v.object({
  _id: v.id("households"),
  _creationTime: v.number(),
  slug: v.string(),
  name: v.string(),
  area: v.optional(v.string()),
  inviteCode: v.string(),
  creatorUserId: v.string(),
  creatorName: v.string(),
  creatorEmail: v.string(),
  createdAt: v.number(),
});

const memberDocValidator = v.object({
  _id: v.id("householdMembers"),
  _creationTime: v.number(),
  householdId: v.id("households"),
  userId: v.optional(v.string()),
  name: v.string(),
  email: v.optional(v.string()),
  phone: v.optional(v.string()),
  role: v.union(v.literal("admin"), v.literal("member")),
  joinedAt: v.number(),
});

const householdPotSummaryValidator = v.object({
  _id: v.id("pots"),
  slug: v.string(),
  title: v.string(),
  category: potCategoryValidator,
  status: potStatusValidator,
  targetAmount: v.number(),
  collectedAmount: v.number(),
  creatorName: v.string(),
  createdAt: v.number(),
  paidCount: v.number(),
  totalContributors: v.number(),
  token: v.optional(v.string()),
  archivedAt: v.optional(v.number()),
});

export const listForUser = query({
  args: {
    userId: v.string(),
    email: v.optional(v.string()),
  },
  returns: v.array(
    v.object({
      household: householdDocValidator,
      role: v.union(v.literal("admin"), v.literal("member")),
      memberCount: v.number(),
      members: v.array(memberDocValidator),
      potCount: v.number(),
      activePotCount: v.number(),
      fulfilledPotCount: v.number(),
      totalPooled: v.number(),
      totalOutstanding: v.number(),
    }),
  ),
  handler: async (ctx, args) => {
    const byUserId = args.userId
      ? await ctx.db
          .query("householdMembers")
          .withIndex("by_userId", (q) => q.eq("userId", args.userId))
          .take(50)
      : [];

    const normalizedEmail = args.email?.trim().toLowerCase() ?? "";
    const byEmail = normalizedEmail
      ? await ctx.db
          .query("householdMembers")
          .withIndex("by_email", (q) => q.eq("email", normalizedEmail))
          .take(50)
      : [];

    const membershipMap = new Map<
      string,
      {
        householdId: (typeof byUserId)[number]["householdId"];
        role: "admin" | "member";
      }
    >();

    for (const m of [...byUserId, ...byEmail]) {
      const key = String(m.householdId);
      const existing = membershipMap.get(key);
      if (!existing || m.role === "admin") {
        membershipMap.set(key, { householdId: m.householdId, role: m.role });
      }
    }

    const items = [];
    for (const entry of membershipMap.values()) {
      const household = await ctx.db.get(entry.householdId);
      if (!household) continue;

      const members = await ctx.db
        .query("householdMembers")
        .withIndex("by_householdId", (q) => q.eq("householdId", household._id))
        .take(50);

      const pots = await ctx.db
        .query("pots")
        .withIndex("by_householdId", (q) => q.eq("householdId", household._id))
        .take(100);

      const activePotCount = pots.filter(
        (p) =>
          p.archivedAt === undefined &&
          (p.status === "collecting" || p.status === "fulfilling"),
      ).length;
      const fulfilledPotCount = pots.filter(
        (p) => p.status === "fulfilled",
      ).length;
      const totalPooled = pots.reduce((sum, p) => sum + p.collectedAmount, 0);
      const totalOutstanding = pots
        .filter((p) => p.archivedAt === undefined && p.status === "collecting")
        .reduce(
          (sum, p) => sum + Math.max(0, p.targetAmount - p.collectedAmount),
          0,
        );

      items.push({
        household,
        role: entry.role,
        memberCount: members.length,
        members,
        potCount: pots.length,
        activePotCount,
        fulfilledPotCount,
        totalPooled,
        totalOutstanding,
      });
    }

    items.sort((a, b) => b.household.createdAt - a.household.createdAt);
    return items;
  },
});

export const getBySlug = query({
  args: {
    slug: v.string(),
  },
  returns: v.union(
    v.null(),
    v.object({
      household: householdDocValidator,
      members: v.array(memberDocValidator),
      pots: v.array(householdPotSummaryValidator),
      metrics: v.object({
        totalTarget: v.number(),
        totalPooled: v.number(),
        totalOutstanding: v.number(),
        collectingCount: v.number(),
        fulfilledCount: v.number(),
      }),
    }),
  ),
  handler: async (ctx, args) => {
    const household = await ctx.db
      .query("households")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .first();
    if (!household) return null;

    const members = await ctx.db
      .query("householdMembers")
      .withIndex("by_householdId", (q) => q.eq("householdId", household._id))
      .take(50);

    const rawPots = await ctx.db
      .query("pots")
      .withIndex("by_householdId", (q) => q.eq("householdId", household._id))
      .take(100);

    rawPots.sort((a, b) => b.createdAt - a.createdAt);

    const pots = [];
    for (const pot of rawPots) {
      const contribs = await ctx.db
        .query("contributions")
        .withIndex("by_potId", (q) => q.eq("potId", pot._id))
        .take(50);
      const paidCount = contribs.filter((c) => c.status === "paid").length;
      pots.push({
        _id: pot._id,
        slug: pot.slug,
        title: pot.title,
        category: pot.category,
        status: pot.status,
        targetAmount: pot.targetAmount,
        collectedAmount: pot.collectedAmount,
        creatorName: pot.creatorName,
        createdAt: pot.createdAt,
        paidCount,
        totalContributors: contribs.length,
        ...(pot.fulfillment?.token ? { token: pot.fulfillment.token } : {}),
        ...(pot.archivedAt !== undefined ? { archivedAt: pot.archivedAt } : {}),
      });
    }

    const totalTarget = rawPots.reduce((sum, p) => sum + p.targetAmount, 0);
    const totalPooled = rawPots.reduce((sum, p) => sum + p.collectedAmount, 0);
    const totalOutstanding = rawPots
      .filter((p) => p.archivedAt === undefined && p.status === "collecting")
      .reduce(
        (sum, p) => sum + Math.max(0, p.targetAmount - p.collectedAmount),
        0,
      );
    const collectingCount = rawPots.filter(
      (p) =>
        p.archivedAt === undefined &&
        (p.status === "collecting" || p.status === "fulfilling"),
    ).length;
    const fulfilledCount = rawPots.filter(
      (p) => p.status === "fulfilled",
    ).length;

    return {
      household,
      members,
      pots,
      metrics: {
        totalTarget,
        totalPooled,
        totalOutstanding,
        collectingCount,
        fulfilledCount,
      },
    };
  },
});

export const getByInviteCode = query({
  args: {
    inviteCode: v.string(),
  },
  returns: v.union(v.null(), householdDocValidator),
  handler: async (ctx, args) => {
    const code = args.inviteCode.trim().toUpperCase();
    if (!code) return null;
    return await ctx.db
      .query("households")
      .withIndex("by_inviteCode", (q) => q.eq("inviteCode", code))
      .first();
  },
});

export const createHousehold = mutation({
  args: {
    slug: v.string(),
    name: v.string(),
    area: v.optional(v.string()),
    inviteCode: v.string(),
    creatorUserId: v.string(),
    creatorName: v.string(),
    creatorEmail: v.string(),
    initialMembers: v.optional(
      v.array(
        v.object({
          name: v.string(),
          email: v.optional(v.string()),
          phone: v.optional(v.string()),
        }),
      ),
    ),
  },
  returns: v.object({
    householdId: v.id("households"),
    slug: v.string(),
    inviteCode: v.string(),
  }),
  handler: async (ctx, args) => {
    const now = Date.now();
    const normalizedCreatorEmail = args.creatorEmail.trim().toLowerCase();

    const householdId = await ctx.db.insert("households", {
      slug: args.slug,
      name: args.name.trim(),
      ...(args.area?.trim() ? { area: args.area.trim() } : {}),
      inviteCode: args.inviteCode.trim().toUpperCase(),
      creatorUserId: args.creatorUserId,
      creatorName: args.creatorName.trim(),
      creatorEmail: normalizedCreatorEmail,
      createdAt: now,
    });

    await ctx.db.insert("householdMembers", {
      householdId,
      userId: args.creatorUserId,
      name: args.creatorName.trim(),
      email: normalizedCreatorEmail || undefined,
      role: "admin",
      joinedAt: now,
    });

    const seenEmails = new Set<string>(
      normalizedCreatorEmail ? [normalizedCreatorEmail] : [],
    );
    for (const member of args.initialMembers ?? []) {
      const cleanName = member.name.trim();
      const cleanEmail = member.email?.trim().toLowerCase() || "";
      if (!cleanName) continue;
      if (cleanEmail && seenEmails.has(cleanEmail)) continue;
      if (cleanEmail) seenEmails.add(cleanEmail);

      await ctx.db.insert("householdMembers", {
        householdId,
        name: cleanName,
        ...(cleanEmail ? { email: cleanEmail } : {}),
        ...(member.phone?.trim() ? { phone: member.phone.trim() } : {}),
        role: "member",
        joinedAt: now,
      });
    }

    return {
      householdId,
      slug: args.slug,
      inviteCode: args.inviteCode.trim().toUpperCase(),
    };
  },
});

export const joinHousehold = mutation({
  args: {
    inviteCode: v.optional(v.string()),
    slug: v.optional(v.string()),
    userId: v.string(),
    name: v.string(),
    email: v.string(),
  },
  returns: v.object({
    householdId: v.id("households"),
    slug: v.string(),
    name: v.string(),
    alreadyMember: v.boolean(),
  }),
  handler: async (ctx, args) => {
    let household = null;
    if (args.inviteCode?.trim()) {
      const normalized = args.inviteCode.trim().toUpperCase();
      household = await ctx.db
        .query("households")
        .withIndex("by_inviteCode", (q) => q.eq("inviteCode", normalized))
        .first();
    } else if (args.slug?.trim()) {
      household = await ctx.db
        .query("households")
        .withIndex("by_slug", (q) => q.eq("slug", args.slug!.trim()))
        .first();
    }

    if (!household) {
      throw new Error("Household not found. Check the invite code or link.");
    }

    const normalizedEmail = args.email.trim().toLowerCase();
    const members = await ctx.db
      .query("householdMembers")
      .withIndex("by_householdId", (q) => q.eq("householdId", household._id))
      .take(100);

    const existingByUser = members.find((m) => m.userId === args.userId);
    if (existingByUser) {
      return {
        householdId: household._id,
        slug: household.slug,
        name: household.name,
        alreadyMember: true,
      };
    }

    const existingByEmail = normalizedEmail
      ? members.find((m) => m.email?.toLowerCase() === normalizedEmail)
      : undefined;

    if (existingByEmail) {
      await ctx.db.patch(existingByEmail._id, {
        userId: args.userId,
        name: args.name.trim() || existingByEmail.name,
        ...(normalizedEmail ? { email: normalizedEmail } : {}),
      });
      return {
        householdId: household._id,
        slug: household.slug,
        name: household.name,
        alreadyMember: false,
      };
    }

    await ctx.db.insert("householdMembers", {
      householdId: household._id,
      userId: args.userId,
      name: args.name.trim() || "Roommate",
      ...(normalizedEmail ? { email: normalizedEmail } : {}),
      role: "member",
      joinedAt: Date.now(),
    });

    return {
      householdId: household._id,
      slug: household.slug,
      name: household.name,
      alreadyMember: false,
    };
  },
});

export const addMember = mutation({
  args: {
    householdId: v.id("households"),
    actorUserId: v.string(),
    actorEmail: v.string(),
    name: v.string(),
    email: v.optional(v.string()),
    phone: v.optional(v.string()),
  },
  returns: v.id("householdMembers"),
  handler: async (ctx, args) => {
    const household = await ctx.db.get(args.householdId);
    if (!household) throw new Error("Household not found.");

    const members = await ctx.db
      .query("householdMembers")
      .withIndex("by_householdId", (q) => q.eq("householdId", args.householdId))
      .take(100);

    const normalizedActorEmail = args.actorEmail.trim().toLowerCase();
    const isAdmin =
      household.creatorUserId === args.actorUserId ||
      members.some(
        (m) =>
          m.role === "admin" &&
          (m.userId === args.actorUserId ||
            (Boolean(normalizedActorEmail) &&
              m.email?.toLowerCase() === normalizedActorEmail)),
      );

    if (!isAdmin) {
      throw new Error("Only a household admin can add roommates directly.");
    }

    if (members.length >= 25) {
      throw new Error("Households support up to 25 members.");
    }

    const cleanName = args.name.trim();
    if (!cleanName) throw new Error("Roommate name is required.");

    const cleanEmail = args.email?.trim().toLowerCase() || "";
    if (
      cleanEmail &&
      members.some((m) => m.email?.toLowerCase() === cleanEmail)
    ) {
      throw new Error("A roommate with that email is already in this household.");
    }

    return await ctx.db.insert("householdMembers", {
      householdId: args.householdId,
      name: cleanName,
      ...(cleanEmail ? { email: cleanEmail } : {}),
      ...(args.phone?.trim() ? { phone: args.phone.trim() } : {}),
      role: "member",
      joinedAt: Date.now(),
    });
  },
});

export const removeMember = mutation({
  args: {
    householdId: v.id("households"),
    memberId: v.id("householdMembers"),
    actorUserId: v.string(),
    actorEmail: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const household = await ctx.db.get(args.householdId);
    if (!household) throw new Error("Household not found.");

    const target = await ctx.db.get(args.memberId);
    if (!target || target.householdId !== args.householdId) {
      throw new Error("Member not found in this household.");
    }

    const members = await ctx.db
      .query("householdMembers")
      .withIndex("by_householdId", (q) => q.eq("householdId", args.householdId))
      .take(100);

    const normalizedActorEmail = args.actorEmail.trim().toLowerCase();
    const isAdmin =
      household.creatorUserId === args.actorUserId ||
      members.some(
        (m) =>
          m.role === "admin" &&
          (m.userId === args.actorUserId ||
            (Boolean(normalizedActorEmail) &&
              m.email?.toLowerCase() === normalizedActorEmail)),
      );
    const isSelf =
      target.userId === args.actorUserId ||
      (Boolean(normalizedActorEmail) &&
        target.email?.toLowerCase() === normalizedActorEmail);

    if (!isAdmin && !isSelf) {
      throw new Error("Only a household admin can remove another roommate.");
    }

    if (target.role === "admin") {
      const adminCount = members.filter((m) => m.role === "admin").length;
      if (adminCount <= 1) {
        throw new Error("Cannot remove the sole household admin.");
      }
    }

    await ctx.db.delete(args.memberId);
    return null;
  },
});

export const deleteHousehold = mutation({
  args: {
    householdId: v.id("households"),
    actorUserId: v.string(),
    actorEmail: v.string(),
  },
  returns: v.object({
    deleted: v.boolean(),
    name: v.string(),
    unlinkedPotCount: v.number(),
  }),
  handler: async (ctx, args) => {
    const household = await ctx.db.get(args.householdId);
    if (!household) throw new Error("Household not found.");

    const members = await ctx.db
      .query("householdMembers")
      .withIndex("by_householdId", (q) => q.eq("householdId", args.householdId))
      .take(100);

    const normalizedActorEmail = args.actorEmail.trim().toLowerCase();
    const isAdmin =
      household.creatorUserId === args.actorUserId ||
      members.some(
        (m) =>
          m.role === "admin" &&
          (m.userId === args.actorUserId ||
            (Boolean(normalizedActorEmail) &&
              m.email?.toLowerCase() === normalizedActorEmail)),
      );

    if (!isAdmin) {
      throw new Error("Only a household admin can delete this household.");
    }

    const pots = await ctx.db
      .query("pots")
      .withIndex("by_householdId", (q) => q.eq("householdId", args.householdId))
      .take(200);

    const blockingPots: string[] = [];
    for (const pot of pots) {
      if (pot.status === "fulfilling" || pot.status === "refunding") {
        blockingPots.push(pot.title);
        continue;
      }

      if (pot.status === "collecting") {
        if (pot.collectedAmount > 0) {
          blockingPots.push(pot.title);
          continue;
        }
        const contribs = await ctx.db
          .query("contributions")
          .withIndex("by_potId", (q) => q.eq("potId", pot._id))
          .take(100);
        if (
          contribs.some(
            (c) =>
              c.status === "paid" ||
              c.status === "initiated" ||
              c.paidAmount > 0,
          )
        ) {
          blockingPots.push(pot.title);
        }
      }
    }

    if (blockingPots.length > 0) {
      throw new Error(
        `Finish or refund ${blockingPots.length} active funded ${
          blockingPots.length === 1 ? "pot" : "pots"
        } before deleting this household (${blockingPots.slice(0, 2).join(", ")}${
          blockingPots.length > 2 ? ", ..." : ""
        }).`,
      );
    }

    for (const pot of pots) {
      await ctx.db.patch(pot._id, {
        householdId: undefined,
        householdSlug: undefined,
      });
    }

    for (const member of members) {
      await ctx.db.delete(member._id);
    }

    await ctx.db.delete(args.householdId);

    return {
      deleted: true,
      name: household.name,
      unlinkedPotCount: pots.length,
    };
  },
});
