import crypto from "node:crypto";

const SERVER_TOKEN_PREFIX = "s1";
const VIEWER_TOKEN_PREFIX = "v1";
const SERVER_TOKEN_TTL_MS = 3 * 60 * 1000; // 3 minutes
const VIEWER_TOKEN_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

function getSharedSecret(): string {
  const secret = (
    process.env.CONVEX_SERVER_SECRET ||
    process.env.CLERK_SECRET_KEY ||
    ""
  ).trim();
  if (!secret) {
    throw new Error(
      "Missing CONVEX_SERVER_SECRET or CLERK_SECRET_KEY for Convex server authentication.",
    );
  }
  return secret;
}

function hmacSha256Hex(secret: string, message: string): string {
  return crypto.createHmac("sha256", secret).update(message).digest("hex");
}

/**
 * Generates a short-lived HMAC-SHA256 signed server token for Next.js -> Convex
 * mutations and server-only queries. Never sends raw secrets in Convex args.
 */
export function createConvexServerToken(secretOverride?: string): string {
  const secret = secretOverride ?? getSharedSecret();
  const expMs = Date.now() + SERVER_TOKEN_TTL_MS;
  const nonce = crypto.randomBytes(12).toString("hex");
  const payload = `${SERVER_TOKEN_PREFIX}.${expMs}.${nonce}`;
  const sig = hmacSha256Hex(secret, payload);
  return `${payload}.${sig}`;
}

/**
 * Generates a signed viewer session token bound to a Clerk-authenticated user
 * for reactive browser `useQuery` calls without exposing raw userId spoofing.
 */
export function createConvexViewerToken(
  user: { userId: string; email: string },
  options?: { ttlMs?: number; secretOverride?: string },
): { token: string; expiresAt: number } {
  const secret = options?.secretOverride ?? getSharedSecret();
  const expiresAt = Date.now() + (options?.ttlMs ?? VIEWER_TOKEN_TTL_MS);
  const json = JSON.stringify({
    userId: user.userId.trim(),
    email: user.email.trim().toLowerCase(),
    exp: expiresAt,
  });
  const payloadB64 = Buffer.from(json, "utf8").toString("base64url");
  const sig = hmacSha256Hex(secret, `${VIEWER_TOKEN_PREFIX}.${payloadB64}`);
  return {
    token: `${VIEWER_TOKEN_PREFIX}.${payloadB64}.${sig}`,
    expiresAt,
  };
}
