import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  createConvexServerToken,
  createConvexViewerToken,
} from "../convex-server";
import {
  requireServerAuth,
  resolveVerifiedViewer,
} from "../../../convex/lib/auth";
import {
  NovacApiError,
  NovacClient,
  extractTrustedWebhookIp,
  isAllowedNovacWebhookIp,
  isNovacConfigured,
  isNovacLiveKey,
  isNovacPendingStatus,
  isNovacSuccessfulStatus,
} from "../novac";
import { checkRateLimit, resetRateLimitsForTests } from "../rate-limit";
import {
  generateSecureHouseholdSlug,
  generateSecureInviteCode,
  generateSecurePotSlug,
} from "../ids";
import { sanitizeRedirectPath } from "../auth";
import {
  extractCallbackReference,
  resolveAppOrigin,
} from "../payment-verification";

describe("Convex server and viewer HMAC authentication", () => {
  const prevServerSecret = process.env.CONVEX_SERVER_SECRET;
  const prevClerkSecret = process.env.CLERK_SECRET_KEY;

  beforeEach(() => {
    process.env.CONVEX_SERVER_SECRET = "test-shared-hmac-secret-32-chars!!";
  });

  afterEach(() => {
    if (prevServerSecret === undefined) {
      delete process.env.CONVEX_SERVER_SECRET;
    } else {
      process.env.CONVEX_SERVER_SECRET = prevServerSecret;
    }
    if (prevClerkSecret === undefined) {
      delete process.env.CLERK_SECRET_KEY;
    } else {
      process.env.CLERK_SECRET_KEY = prevClerkSecret;
    }
  });

  it("verifies a valid Next.js -> Convex server token", async () => {
    const token = createConvexServerToken();
    await assert.doesNotReject(() => requireServerAuth(token));
  });

  it("rejects tampered, malformed, or wrong-secret server tokens", async () => {
    const valid = createConvexServerToken();
    const tampered = `${valid.slice(0, -1)}${valid.endsWith("a") ? "b" : "a"}`;
    await assert.rejects(() => requireServerAuth(tampered));

    const wrongSecret = createConvexServerToken("completely-different-secret");
    await assert.rejects(() => requireServerAuth(wrongSecret));

    await assert.rejects(() => requireServerAuth("invalid-token"));
  });

  it("round-trips a signed viewer session token and rejects tampering or expiry", async () => {
    const fakeCtx = {
      auth: {
        getUserIdentity: async () => null,
      },
    } as unknown as Parameters<typeof resolveVerifiedViewer>[0];

    const { token } = createConvexViewerToken({
      userId: "user_123",
      email: "Chidinma@Example.com",
    });

    const viewer = await resolveVerifiedViewer(fakeCtx, token);
    assert.deepEqual(viewer, {
      userId: "user_123",
      email: "chidinma@example.com",
    });

    const tampered = `${token.slice(0, -1)}${token.endsWith("0") ? "1" : "0"}`;
    assert.equal(await resolveVerifiedViewer(fakeCtx, tampered), null);

    const expired = createConvexViewerToken(
      { userId: "user_123", email: "chidinma@example.com" },
      { ttlMs: -60_000 },
    );
    assert.equal(await resolveVerifiedViewer(fakeCtx, expired.token), null);
  });
});

describe("Novac Test API-only enforcement and webhook IP checks", () => {
  const prevPk = process.env.NOVAC_PUBLIC_KEY;
  const prevSk = process.env.NOVAC_SECRET_KEY;
  const prevIps = process.env.NOVAC_WEBHOOK_ALLOWED_IPS;

  afterEach(() => {
    if (prevPk === undefined) delete process.env.NOVAC_PUBLIC_KEY;
    else process.env.NOVAC_PUBLIC_KEY = prevPk;
    if (prevSk === undefined) delete process.env.NOVAC_SECRET_KEY;
    else process.env.NOVAC_SECRET_KEY = prevSk;
    if (prevIps === undefined) delete process.env.NOVAC_WEBHOOK_ALLOWED_IPS;
    else process.env.NOVAC_WEBHOOK_ALLOWED_IPS = prevIps;
  });

  it("accepts Novac test keys and blocks live keys", async () => {
    assert.equal(isNovacLiveKey("nc_livepk_abc123456789"), true);
    assert.equal(isNovacLiveKey("nc_livesk_abc123456789"), true);
    assert.equal(isNovacLiveKey("nc_testpk_abc123456789"), false);
    assert.equal(isNovacLiveKey("nc_testsk_abc123456789"), false);

    process.env.NOVAC_PUBLIC_KEY = "nc_testpk_example_valid_test_key";
    process.env.NOVAC_SECRET_KEY = "nc_testsk_example_valid_test_key";
    const testStatus = isNovacConfigured();
    assert.equal(testStatus.configured, true);
    assert.equal(testStatus.mode, "test");
    assert.equal(testStatus.liveKeyRejected, false);

    process.env.NOVAC_PUBLIC_KEY = "nc_livepk_real_account_key_123";
    process.env.NOVAC_SECRET_KEY = "nc_livesk_real_account_key_123";
    const liveStatus = isNovacConfigured();
    assert.equal(liveStatus.configured, false);
    assert.equal(liveStatus.mode, "live_blocked");
    assert.equal(liveStatus.liveKeyRejected, true);

    const liveClient = new NovacClient({
      publicKey: "nc_livepk_real_account_key_123",
      secretKey: "nc_livesk_real_account_key_123",
    });

    await assert.rejects(
      () => liveClient.getBillsBalance(),
      (err: unknown) =>
        err instanceof NovacApiError &&
        err.httpStatus === 403 &&
        err.message.toLowerCase().includes("test api"),
    );

    await assert.rejects(
      () =>
        liveClient.initiateCheckout({
          amount: 1000,
          currency: "NGN",
          checkoutCustomerData: {
            email: "test@example.com",
            firstName: "Test",
            lastName: "User",
          },
        }),
      (err: unknown) =>
        err instanceof NovacApiError &&
        err.httpStatus === 403 &&
        err.message.toLowerCase().includes("test api"),
    );
  });

  it("recognizes Novac success and pending status variants", () => {
    assert.equal(isNovacSuccessfulStatus("successful"), true);
    assert.equal(isNovacSuccessfulStatus("success"), true);
    assert.equal(isNovacSuccessfulStatus("SUCCESS"), true);
    assert.equal(isNovacSuccessfulStatus("failed"), false);
    assert.equal(isNovacPendingStatus("pending"), true);
    assert.equal(isNovacPendingStatus("verification_pending"), true);
    assert.equal(isNovacPendingStatus("successful"), false);
  });

  it("rejects spoofed leftmost X-Forwarded-For IP and honors trusted proxy headers", () => {
    process.env.NOVAC_WEBHOOK_ALLOWED_IPS = "18.233.137.110";

    const spoofedHeaders = new Headers({
      "x-forwarded-for": "18.233.137.110, 203.0.113.99",
    });
    const extractedSpoofed = extractTrustedWebhookIp(spoofedHeaders);
    assert.equal(extractedSpoofed, "203.0.113.99");
    assert.equal(isAllowedNovacWebhookIp(extractedSpoofed), false);

    const trustedVercelHeaders = new Headers({
      "x-forwarded-for": "198.51.100.4",
      "x-vercel-forwarded-for": "18.233.137.110",
    });
    const extractedVercel = extractTrustedWebhookIp(trustedVercelHeaders);
    assert.equal(extractedVercel, "18.233.137.110");
    assert.equal(isAllowedNovacWebhookIp(extractedVercel), true);
  });
});

describe("Redirect sanitization, origin resolution, IDs, and rate limiting", () => {
  const prevAppUrl = process.env.NEXT_PUBLIC_APP_URL;

  afterEach(() => {
    if (prevAppUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = prevAppUrl;
    resetRateLimitsForTests();
  });

  it("blocks open-redirect payloads in sanitizeRedirectPath", () => {
    assert.equal(sanitizeRedirectPath("/pot/flat-123?paid=1"), "/pot/flat-123?paid=1");
    assert.equal(sanitizeRedirectPath("//evil.com/phish", "/dashboard"), "/dashboard");
    assert.equal(sanitizeRedirectPath("/\\evil.com", "/dashboard"), "/dashboard");
    assert.equal(sanitizeRedirectPath("https://evil.com", "/dashboard"), "/dashboard");
    assert.equal(sanitizeRedirectPath("/pot/a\r\nSet-Cookie:x=1", "/dashboard"), "/dashboard");
  });

  it("prefers NEXT_PUBLIC_APP_URL in resolveAppOrigin", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://rumi.example.com/";
    const origin = resolveAppOrigin({
      nextUrl: new URL("http://spoofed.local/api/pots/x/pay"),
    } as Parameters<typeof resolveAppOrigin>[0]);
    assert.equal(origin, "https://rumi.example.com");

    const ref = extractCallbackReference(
      new URLSearchParams("trxref=RUMI-ABC-123456"),
    );
    assert.equal(ref, "RUMI-ABC-123456");
  });

  it("generates high-entropy slugs and invite codes", () => {
    const potSlug = generateSecurePotSlug("June Electricity!");
    assert.match(potSlug, /^june-electricity-[0-9a-f]{8}$/);

    const hhSlug = generateSecureHouseholdSlug("Flat 3B Yaba");
    assert.match(hhSlug, /^flat-3b-yaba-[0-9a-f]{8}$/);

    const code = generateSecureInviteCode();
    assert.match(code, /^[A-HJ-NP-Z2-9]{8}$/);
  });

  it("enforces sliding-window rate limits", () => {
    const t0 = 1_700_000_000_000;
    assert.equal(checkRateLimit("k1", 2, 10_000, t0).allowed, true);
    assert.equal(checkRateLimit("k1", 2, 10_000, t0 + 1000).allowed, true);
    const blocked = checkRateLimit("k1", 2, 10_000, t0 + 2000);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSec >= 1);
    assert.equal(checkRateLimit("k1", 2, 10_000, t0 + 10_001).allowed, true);
  });
});
