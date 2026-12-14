"use client";

import { ConvexProvider, ConvexReactClient } from "convex/react";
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
  if (!convex) {
    return (
      <ConvexConfiguredContext.Provider value={false}>
        {children}
      </ConvexConfiguredContext.Provider>
    );
  }

  return (
    <ConvexConfiguredContext.Provider value={true}>
      <ConvexProvider client={convex}>{children}</ConvexProvider>
    </ConvexConfiguredContext.Provider>
  );
}
