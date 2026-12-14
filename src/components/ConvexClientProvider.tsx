"use client";

import { ConvexProvider, ConvexReactClient } from "convex/react";
import { MotionConfig } from "motion/react";
import { createContext, ReactNode, useContext } from "react";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL?.trim();
const convex =
  convexUrl && convexUrl.includes("://")
    ? new ConvexReactClient(convexUrl)
    : null;

const ConvexConfiguredContext = createContext(false);

export function useConvexConfigured(): boolean {
  return useContext(ConvexConfiguredContext);
}

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  const content = (
    <MotionConfig
      reducedMotion="user"
      transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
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
