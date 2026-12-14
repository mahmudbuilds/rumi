import { Suspense } from "react";
import { AuthenticateWithRedirectCallback } from "@clerk/nextjs";

function SsoCallbackHandler() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 bg-white px-6 text-center">
      <div className="font-display text-2xl font-bold tracking-[-0.04em] text-[#191C1F]">
        rumi
      </div>
      <p className="text-sm text-[#656B72]">Completing your sign-in...</p>
      <AuthenticateWithRedirectCallback
        signInFallbackRedirectUrl="/dashboard"
        signUpFallbackRedirectUrl="/dashboard"
      />
    </div>
  );
}

export default function SsoCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[100dvh] items-center justify-center bg-white" />
      }
    >
      <SsoCallbackHandler />
    </Suspense>
  );
}
