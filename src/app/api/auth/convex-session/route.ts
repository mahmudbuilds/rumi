import { connection, NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth";
import { createConvexViewerToken } from "@/lib/convex-server";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

/**
 * Issues a short-lived HMAC-signed viewer session token for the signed-in
 * Clerk user so reactive browser Convex queries can verify identity safely.
 */
export async function GET() {
  await connection();
  const authResult = await requireAuthenticatedUser(
    "Sign in to access your live rumi session.",
  );
  if (!authResult.ok) {
    return NextResponse.json(
      { authenticated: false, token: null, expiresAt: null },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const { token, expiresAt } = createConvexViewerToken({
      userId: authResult.user.userId,
      email: authResult.user.email,
    });

    return NextResponse.json(
      { authenticated: true, token, expiresAt },
      { headers: NO_STORE_HEADERS },
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Convex session signing is not configured.",
      },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
}
