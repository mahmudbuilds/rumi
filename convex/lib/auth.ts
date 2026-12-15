import type { GenericQueryCtx, GenericMutationCtx } from "convex/server";
import type { DataModel } from "../_generated/dataModel";

export interface VerifiedViewer {
  userId: string;
  email: string;
}

const SERVER_TOKEN_PREFIX = "s1";
const VIEWER_TOKEN_PREFIX = "v1";
const MAX_SERVER_TOKEN_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_VIEWER_TOKEN_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours

function getSharedSecret(): string {
  const secret = (
    process.env.CONVEX_SERVER_SECRET ||
    process.env.CLERK_SECRET_KEY ||
    ""
  ).trim();
  if (!secret) {
    throw new Error(
      "Convex server auth secret is missing. Configure CONVEX_SERVER_SECRET or CLERK_SECRET_KEY in your Convex deployment.",
    );
  }
  return secret;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function decodeBase64UrlToUtf8(input: string): string | null {
  try {
    const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
    const padded =
      normalized.length % 4 === 0
        ? normalized
        : normalized + "=".repeat(4 - (normalized.length % 4));
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return bytesToHex(new Uint8Array(sig));
}

/**
 * Verifies that a Convex mutation or internal server query was called by the
 * trusted Next.js backend, preventing direct unauthenticated browser calls.
 */
export async function requireServerAuth(serverToken: string): Promise<void> {
  const secret = getSharedSecret();
  const parts = serverToken.trim().split(".");
  if (parts.length !== 4 || parts[0] !== SERVER_TOKEN_PREFIX) {
    throw new Error("Unauthorized Convex server request.");
  }

  const [, expRaw, nonce, providedSig] = parts;
  const expMs = Number(expRaw);
  const now = Date.now();
  if (
    !Number.isFinite(expMs) ||
    !nonce ||
    nonce.length < 8 ||
    !providedSig ||
    expMs < now - 30_000 ||
    expMs > now + MAX_SERVER_TOKEN_WINDOW_MS
  ) {
    throw new Error("Expired or invalid Convex server token.");
  }

  const expectedSig = await hmacSha256Hex(
    secret,
    `${SERVER_TOKEN_PREFIX}.${expRaw}.${nonce}`,
  );
  if (!constantTimeEqual(expectedSig, providedSig.toLowerCase())) {
    throw new Error("Invalid Convex server token signature.");
  }
}

/**
 * Resolves the authenticated viewer from either native Convex/Clerk JWT auth
 * (`ctx.auth.getUserIdentity()`) or a signed viewer session token issued by
 * Next.js `/api/auth/convex-session`. Never trusts raw userId/email arguments.
 */
export async function resolveVerifiedViewer(
  ctx: Pick<GenericQueryCtx<DataModel> | GenericMutationCtx<DataModel>, "auth">,
  viewerToken?: string,
): Promise<VerifiedViewer | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (identity?.subject) {
    return {
      userId: identity.subject,
      email: (identity.email ?? "").trim().toLowerCase(),
    };
  }

  if (!viewerToken?.trim()) {
    return null;
  }

  let secret: string;
  try {
    secret = getSharedSecret();
  } catch {
    return null;
  }

  const parts = viewerToken.trim().split(".");
  if (parts.length !== 3 || parts[0] !== VIEWER_TOKEN_PREFIX) {
    return null;
  }

  const [, payloadB64, providedSig] = parts;
  if (!payloadB64 || !providedSig) return null;

  const expectedSig = await hmacSha256Hex(
    secret,
    `${VIEWER_TOKEN_PREFIX}.${payloadB64}`,
  );
  if (!constantTimeEqual(expectedSig, providedSig.toLowerCase())) {
    return null;
  }

  const decoded = decodeBase64UrlToUtf8(payloadB64);
  if (!decoded) return null;

  try {
    const parsed = JSON.parse(decoded) as {
      userId?: unknown;
      email?: unknown;
      exp?: unknown;
    };
    const now = Date.now();
    if (
      typeof parsed.userId !== "string" ||
      !parsed.userId.trim() ||
      typeof parsed.exp !== "number" ||
      !Number.isFinite(parsed.exp) ||
      parsed.exp < now ||
      parsed.exp > now + MAX_VIEWER_TOKEN_WINDOW_MS
    ) {
      return null;
    }

    return {
      userId: parsed.userId.trim(),
      email:
        typeof parsed.email === "string"
          ? parsed.email.trim().toLowerCase()
          : "",
    };
  } catch {
    return null;
  }
}

export function normalizeEmail(email?: string | null): string {
  return email?.trim().toLowerCase() ?? "";
}

export function isIdentityMatch(
  viewer: { userId?: string | null; email?: string | null } | null,
  target: { userId?: string | null; email?: string | null },
): boolean {
  if (!viewer) return false;
  if (viewer.userId && target.userId && viewer.userId === target.userId) {
    return true;
  }
  const viewerEmail = normalizeEmail(viewer.email);
  const targetEmail = normalizeEmail(target.email);
  return Boolean(viewerEmail && targetEmail && viewerEmail === targetEmail);
}

export function maskIdentifier(value: string, visibleTail = 4): string {
  const clean = value.trim();
  if (clean.length <= visibleTail) return "••••";
  return `${"•".repeat(Math.min(6, clean.length - visibleTail))}${clean.slice(-visibleTail)}`;
}
