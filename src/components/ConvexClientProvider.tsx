"use client";

import { useAuth } from "@clerk/nextjs";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { MotionConfig } from "motion/react";
import {
  createContext,
  ReactNode,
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
}

const ConvexViewerSessionContext = createContext<ConvexViewerSession>({
  viewerToken: null,
  isSessionReady: false,
});

export function useConvexConfigured(): boolean {
  return useContext(ConvexConfiguredContext);
}

export function useConvexViewerSession(): ConvexViewerSession {
  return useContext(ConvexViewerSessionContext);
}

function ConvexViewerSessionProvider({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const [sessionState, setSessionState] = useState<{
    forUserId: string | null;
    token: string | null;
    settled: boolean;
  }>({ forUserId: null, token: null, settled: false });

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
          if (!cancelled) {
            setSessionState({ forUserId: userId, token: null, settled: true });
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
        setSessionState({ forUserId: userId, token: nextToken, settled: true });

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
          setSessionState({ forUserId: userId, token: null, settled: true });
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
  }, [isLoaded, isSignedIn, userId]);

  const viewerToken =
    isLoaded && isSignedIn && userId && sessionState.forUserId === userId
      ? sessionState.token
      : null;

  const isSessionReady = !isLoaded
    ? false
    : !isSignedIn
      ? true
      : sessionState.forUserId === userId && sessionState.settled;

  return (
    <ConvexViewerSessionContext.Provider
      value={{ viewerToken, isSessionReady }}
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
