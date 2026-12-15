"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowClockwise, ArrowLeft, WarningCircle } from "@phosphor-icons/react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[rumi] Unhandled application error:", error);
  }, [error]);
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#F5F6F8] px-5 pb-28 text-center">
      <div className="rumi-surface w-full max-w-md p-7 sm:p-9">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FDECEC] text-[#B42318]">
          <WarningCircle size={28} weight="fill" />
        </div>
        <h1 className="font-display mt-5 text-2xl font-bold tracking-[-0.03em] text-[#191C1F]">
          Something went wrong
        </h1>
        <p className="mt-2 text-sm text-[#525860]">
          We hit an unexpected snag loading this page. Your pots and payments
          are safe.
        </p>
        <div className="mt-6 flex flex-col justify-center gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={() => reset()}
            className="rumi-pill-dark w-full px-6 py-3 text-sm sm:w-auto"
          >
            <ArrowClockwise size={15} weight="bold" />
            <span>Try again</span>
          </button>
          <Link
            href="/"
            className="rumi-pill-outline w-full px-6 py-3 text-sm sm:w-auto"
          >
            <ArrowLeft size={15} weight="bold" />
            <span>Back to home</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
