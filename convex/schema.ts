import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const potCategoryValidator = v.union(
  v.literal("electricity"),
  v.literal("data"),
  v.literal("payout"),
);

export const potStatusValidator = v.union(
  v.literal("collecting"),
  v.literal("fulfilling"),
  v.literal("fulfilled"),
  v.literal("refunding"),
  v.literal("refunded"),
  v.literal("failed"),
);

export const contributionStatusValidator = v.union(
  v.literal("unpaid"),
  v.literal("initiated"),
  v.literal("paid"),
  v.literal("refunded"),
  v.literal("failed"),
);

export const auditEventTypeValidator = v.union(
  v.literal("checkout_initiated"),
  v.literal("checkout_verified"),
  v.literal("webhook_received"),
  v.literal("meter_validated"),
  v.literal("bank_verified"),
  v.literal("virtual_account_created"),
  v.literal("virtual_account_deposit"),
  v.literal("bill_purchased"),
  v.literal("payout_initiated"),
  v.literal("payout_webhook"),
  v.literal("fulfillment_retry"),
  v.literal("refund_initiated"),
  v.literal("payment_reminder_sent"),
  v.literal("pot_archived"),
  v.literal("pot_unarchived"),
  v.literal("pot_deleted"),
  v.literal("household_deleted"),
  v.literal("late_payment"),
  v.literal("error"),
);

export default defineSchema({
  households: defineTable({
    slug: v.string(),
    name: v.string(),
    area: v.optional(v.string()),
    inviteCode: v.string(),
    creatorUserId: v.string(),
    creatorName: v.string(),
    creatorEmail: v.string(),
    createdAt: v.number(),
  })
    .index("by_slug", ["slug"])
    .index("by_inviteCode", ["inviteCode"])
    .index("by_createdAt", ["createdAt"]),

  householdMembers: defineTable({
    householdId: v.id("households"),
    userId: v.optional(v.string()),
    name: v.string(),
    email: v.optional(v.string()),
    phone: v.optional(v.string()),
    role: v.union(v.literal("admin"), v.literal("member")),
    joinedAt: v.number(),
  })
    .index("by_householdId", ["householdId"])
    .index("by_userId", ["userId"])
    .index("by_email", ["email"]),

  pots: defineTable({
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
    electricityDetails: v.optional(
      v.object({
        serviceId: v.string(),
        providerName: v.string(),
        meterNumber: v.string(),
        meterType: v.union(v.literal("prepaid"), v.literal("postpaid")),
        customerName: v.string(),
        customerAddress: v.string(),
        minimumAmount: v.number(),
      }),
    ),
    dataDetails: v.optional(
      v.object({
        serviceId: v.string(),
        providerName: v.string(),
        productId: v.string(),
        planName: v.string(),
        phoneNumber: v.string(),
      }),
    ),
    payoutDetails: v.optional(
      v.object({
        bankCode: v.string(),
        bankName: v.string(),
        accountNumber: v.string(),
        accountName: v.string(),
        narration: v.string(),
      }),
    ),
    virtualAccount: v.optional(
      v.object({
        reference: v.string(),
        accountNumber: v.string(),
        accountName: v.string(),
        bankCode: v.string(),
        bankName: v.string(),
        accountType: v.string(),
      }),
    ),
    fulfillment: v.optional(
      v.object({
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
        mode: v.union(
          v.literal("live_novac"),
          v.literal("sandbox_simulated"),
        ),
      }),
    ),
    archivedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_slug", ["slug"])
    .index("by_status", ["status"])
    .index("by_createdAt", ["createdAt"])
    .index("by_creatorUserId", ["creatorUserId"])
    .index("by_creatorEmail", ["creatorEmail"])
    .index("by_householdId", ["householdId"])
    .index("by_virtualAccountNumber", ["virtualAccount.accountNumber"])
    .index("by_virtualAccountReference", ["virtualAccount.reference"])
    .index("by_fulfillmentReference", ["fulfillment.reference"]),

  contributions: defineTable({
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
  })
    .index("by_potId", ["potId"])
    .index("by_transactionReference", ["transactionReference"])
    .index("by_claimedByUserId", ["claimedByUserId"])
    .index("by_roommateEmail", ["roommateEmail"]),

  paymentAttempts: defineTable({
    potId: v.id("pots"),
    potSlug: v.string(),
    contributionId: v.id("contributions"),
    transactionReference: v.string(),
    amount: v.number(),
    status: v.union(
      v.literal("initiated"),
      v.literal("paid"),
      v.literal("superseded"),
      v.literal("failed"),
    ),
    createdAt: v.number(),
  })
    .index("by_transactionReference", ["transactionReference"])
    .index("by_contributionId", ["contributionId"])
    .index("by_potId", ["potId"]),

  paymentReminders: defineTable({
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
  })
    .index("by_potId", ["potId"])
    .index("by_targetUserId", ["targetUserId"])
    .index("by_targetEmail", ["targetEmail"])
    .index("by_createdAt", ["createdAt"]),

  novacAuditLogs: defineTable({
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
  })
    .index("by_potId", ["potId"])
    .index("by_createdAt", ["createdAt"]),
});
