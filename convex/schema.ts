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
  v.literal("error"),
);

export default defineSchema({
  pots: defineTable({
    slug: v.string(),
    title: v.string(),
    hostelOrArea: v.optional(v.string()),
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
    createdAt: v.number(),
  })
    .index("by_slug", ["slug"])
    .index("by_status", ["status"])
    .index("by_createdAt", ["createdAt"])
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
  })
    .index("by_potId", ["potId"])
    .index("by_transactionReference", ["transactionReference"])
    .index("by_claimedByUserId", ["claimedByUserId"]),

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
