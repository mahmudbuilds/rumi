"use client";

import { useAuth } from "@clerk/nextjs";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { MotionConfig } from "motion/react";
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL?.trim();
const convex =
  convexUrl && convexUrl.includes("://")
    ? new ConvexReactClient(convexUrl)
    : null;

const ConvexConfiguredContext = createContext(false);

interface ConvexViewerSession {
  viewerToken: string | null;
  isSessionReady: boolean;
  sessionError: string | null;
  retrySession: () => void;
}

const ConvexViewerSessionContext = createContext<ConvexViewerSession>({
  viewerToken: null,
  isSessionReady: false,
  sessionError: null,
  retrySession: () => {},
});

export function useConvexConfigured(): boolean {
  return useContext(ConvexConfiguredContext);
}

export function useConvexViewerSession(): ConvexViewerSession {
  return useContext(ConvexViewerSessionContext);
}

function ConvexViewerSessionProvider({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const [reloadNonce, setReloadNonce] = useState(0);
  const [sessionState, setSessionState] = useState<{
    forUserId: string | null;
    token: string | null;
    error: string | null;
    settled: boolean;
  }>({ forUserId: null, token: null, error: null, settled: false });

  const retrySession = useCallback(() => {
    setSessionState((prev) => ({
      ...prev,
      error: null,
      settled: false,
    }));
    setReloadNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!isLoaded || !isSignedIn || !userId) {
      return;
    }

    let cancelled = false;
    let refreshTimer: number | null = null;

    const loadToken = async () => {
      try {
        const res = await fetch("/api/auth/convex-session", {
          cache: "no-store",
        });
        if (!res.ok) {
          let errMsg = "Could not establish your live session.";
          try {
            const errJson = (await res.json()) as { error?: string };
            if (typeof errJson.error === "string" && errJson.error.trim()) {
              errMsg = errJson.error.trim();
            }
          } catch {
            // Ignore non-JSON error body
          }
          if (!cancelled) {
            setSessionState({
              forUserId: userId,
              token: null,
              error: errMsg,
              settled: true,
            });
          }
          return;
        }
        const json = (await res.json()) as {
          authenticated?: boolean;
          token?: string | null;
          expiresAt?: number | null;
        };
        if (cancelled) return;

        const nextToken =
          json.authenticated && typeof json.token === "string"
            ? json.token
            : null;
        setSessionState({
          forUserId: userId,
          token: nextToken,
          error: nextToken ? null : "Could not verify your live session.",
          settled: true,
        });

        if (nextToken && typeof json.expiresAt === "number") {
          const refreshInMs = Math.max(
            60_000,
            Math.min(45 * 60 * 1000, json.expiresAt - Date.now() - 5 * 60_000),
          );
          refreshTimer = window.setTimeout(() => {
            void loadToken();
          }, refreshInMs);
        }
      } catch {
        if (!cancelled) {
          setSessionState({
            forUserId: userId,
            token: null,
            error: "Network error while connecting your live session.",
            settled: true,
          });
        }
      }
    };

    void loadToken();

    return () => {
      cancelled = true;
      if (refreshTimer !== null) {
        window.clearTimeout(refreshTimer);
      }
    };
  }, [isLoaded, isSignedIn, userId, reloadNonce]);

  const viewerToken =
    isLoaded && isSignedIn && userId && sessionState.forUserId === userId
      ? sessionState.token
      : null;

  const sessionError =
    isLoaded && isSignedIn && userId && sessionState.forUserId === userId
      ? sessionState.error
      : null;

  const isSessionReady = !isLoaded
    ? false
    : !isSignedIn
      ? true
      : sessionState.forUserId === userId && sessionState.settled;

  return (
    <ConvexViewerSessionContext.Provider
      value={{ viewerToken, isSessionReady, sessionError, retrySession }}
    >
      {children}
    </ConvexViewerSessionContext.Provider>
  );
}

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  const content = (
    <MotionConfig
      reducedMotion="user"
      transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
    >
      <ConvexViewerSessionProvider>{children}</ConvexViewerSessionProvider>
    </MotionConfig>
  );

  if (!convex) {
    return (
      <ConvexConfiguredContext.Provider value={false}>
        {content}
      </ConvexConfiguredContext.Provider>
    );
  }

  return (
    <ConvexConfiguredContext.Provider value={true}>
      <ConvexProvider client={convex}>{content}</ConvexProvider>
    </ConvexConfiguredContext.Provider>
  );
}
