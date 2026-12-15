import { auth, currentUser } from "@clerk/nextjs/server";
import { NextRequest, NextResponse } from "next/server";

export interface AuthenticatedUser {
  userId: string;
  email: string;
  fullName: string;
}

/**
 * Verifies a signed-in Clerk user for protected API routes.
 * Returns either the authenticated user or a standardized 401 JSON response.
 */
export async function requireAuthenticatedUser(
  customMessage = "You must be signed in to a rumi account to continue.",
): Promise<
  | { ok: true; user: AuthenticatedUser }
  | { ok: false; response: NextResponse }
> {
  const { userId } = await auth();
  if (!userId) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: customMessage, requiresAuth: true },
        { status: 401 },
      ),
    };
  }

  const clerkUser = await currentUser();
  const primaryEmail =
    clerkUser?.emailAddresses
      .find((e) => e.id === clerkUser.primaryEmailAddressId)
      ?.emailAddress?.trim()
      .toLowerCase() ||
    clerkUser?.emailAddresses[0]?.emailAddress?.trim().toLowerCase() ||
    "";

  const fullName =
    [clerkUser?.firstName, clerkUser?.lastName].filter(Boolean).join(" ") ||
    clerkUser?.username ||
    primaryEmail.split("@")[0] ||
    "Rumi Member";

  return {
    ok: true,
    user: {
      userId,
      email: primaryEmail,
      fullName,
    },
  };
}

export function isServerConvexConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL?.trim();
  return Boolean(url && url.includes("://"));
}

/**
 * Parses a JSON request body cleanly, returning a 400 response instead of 500
 * when the client sends malformed JSON or a non-object payload.
 */
export async function parseJsonObject<T extends object>(
  req: NextRequest,
): Promise<{ ok: true; body: T } | { ok: false; response: NextResponse }> {
  try {
    const parsed: unknown = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Request body must be a valid JSON object." },
          { status: 400 },
        ),
      };
    }
    return { ok: true, body: parsed as T };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 },
      ),
    };
  }
}

/**
 * Ensures redirect_url values stay strictly on-origin relative paths.
 * Blocks protocol-relative (`//`), backslash-prefixed (`/\`), and scheme URLs.
 */
export function sanitizeRedirectPath(
  raw: string | null | undefined,
  fallback = "/",
): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    /[\r\n]/.test(trimmed)
  ) {
    return fallback;
  }
  return trimmed;
}
