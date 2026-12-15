"use client";

import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle,
  Lightning,
  ShieldCheck,
  WifiHigh,
} from "@phosphor-icons/react";
import type { ReactNode } from "react";

interface AuthShellProps {
  mode: "sign-in" | "sign-up";
  children: ReactNode;
}

export function AuthShell({ mode, children }: AuthShellProps) {
  const isSignUp = mode === "sign-up";

  return (
    <div className="grid min-h-[100dvh] bg-white lg:grid-cols-12">
      {/* Left Architectural Dark Brand Panel (Zero blurry background image) */}
      <div className="relative hidden overflow-hidden bg-[#0B0D10] lg:col-span-6 lg:flex lg:flex-col lg:justify-between lg:p-10 xl:p-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(50% 45% at 10% 10%, rgba(0, 117, 235, 0.22) 0%, rgba(0, 117, 235, 0) 70%), radial-gradient(45% 40% at 92% 92%, rgba(16, 185, 129, 0.14) 0%, rgba(16, 185, 129, 0) 70%)",
          }}
        />

        {/* Brand Mark */}
        <div className="relative z-10 flex items-center justify-between">
          <Link
            href="/"
            className="font-display text-[28px] font-bold tracking-[-0.045em] text-white"
          >
            rumi
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-xs font-medium text-white/90">
            <ShieldCheck size={14} weight="fill" className="text-emerald-400" />
            <span>Protected Payments</span>
          </span>
        </div>

        {/* Crisp Interactive-Feel Split Pot Preview Card */}
        <div className="relative z-10 mx-auto my-auto w-full max-w-[370px] space-y-3">
          <div className="rounded-[28px] border border-white/12 bg-[#14171C] p-6 text-white shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-white/65">
                {isSignUp ? "House Bills · Shared Pot" : "Shared Electricity · Prepaid"}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-[#191C1F]">
                <Lightning size={12} weight="fill" className="text-[#0075EB]" />
                <span>{isSignUp ? "3 of 3 paid" : "Auto-pays"}</span>
              </span>
            </div>

            <div className="font-display tabular-nums mt-4 text-4xl font-bold tracking-[-0.035em]">
              {isSignUp ? "₦18,000" : "₦12,000"}
            </div>

            <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div className="h-full w-full rounded-full bg-[#0075EB]" />
            </div>

            <div className="mt-5 space-y-2.5">
              <div className="flex items-center justify-between rounded-2xl bg-white p-3.5 text-[#191C1F]">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#191C1F] text-white">
                    <CheckCircle size={16} weight="fill" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold leading-tight">
                      {isSignUp ? "Landlord Paid" : "Tunde paid share"}
                    </div>
                    <div className="text-[11px] text-[#656B72]">
                      {isSignUp ? "Instant bank transfer" : "OPay · Just now"}
                    </div>
                  </div>
                </div>
                <span className="font-display tabular-nums text-xs font-bold text-[#0B7A43]">
                  {isSignUp ? "₦18,000" : "+₦4,000"}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 text-white">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0075EB]/20 text-[#6EB7FF]">
                    <WifiHigh size={16} weight="bold" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold leading-tight">
                      Chidinma paid share
                    </div>
                    <div className="text-[11px] text-white/55">Card · Cleared</div>
                  </div>
                </div>
                <span className="font-display tabular-nums text-xs font-bold text-emerald-400">
                  +₦4,000
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Caption */}
        <div className="relative z-10 max-w-md text-white">
          <p className="font-display text-2xl font-semibold leading-snug tracking-[-0.025em]">
            {isSignUp
              ? "Split flat light, Wi-Fi, and rent in one tap."
              : "Welcome back to effortless roommate bills."}
          </p>
          <p className="mt-2 text-sm text-white/60">
            Track every share live and settle your bills automatically the moment everyone clears.
          </p>
        </div>
      </div>

      {/* Right Clean Auth Form Panel */}
      <div className="flex min-w-0 flex-col justify-between px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-10 sm:py-8 lg:col-span-6 lg:px-16 xl:px-24">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex min-h-[38px] items-center gap-2 rounded-full border border-black/10 px-3.5 py-1.5 text-xs font-medium text-[#191C1F] transition-[border-color,background-color,transform] duration-150 active:scale-[0.97] [@media(hover:hover)]:hover:border-black/30 [@media(hover:hover)]:hover:bg-[#F5F6F8]"
          >
            <ArrowLeft size={14} weight="bold" />
            <span>Back to rumi</span>
          </Link>

          <Link
            href="/"
            className="font-display text-2xl font-bold tracking-[-0.045em] text-[#191C1F] lg:hidden"
          >
            rumi
          </Link>
        </div>

        <div className="mx-auto my-auto w-full max-w-[410px] py-8 sm:py-10">
          {children}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#656B72]">
          <span>Protected &amp; encrypted</span>
          <span>rumi shared bills</span>
        </div>
      </div>
    </div>
  );
}
