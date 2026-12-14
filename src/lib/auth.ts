import { auth, currentUser } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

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
 * Ensures redirect_url values stay strictly on-origin relative paths.
 */
export function sanitizeRedirectPath(
  raw: string | null | undefined,
  fallback = "/",
): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return fallback;
  }
  return trimmed;
}
