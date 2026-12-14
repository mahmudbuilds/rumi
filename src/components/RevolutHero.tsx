"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowDown,
  Bank,
  CheckCircle,
  Lightning,
  ShieldCheck,
  WifiHigh,
} from "@phosphor-icons/react";

/**
 * Revolut-inspired 1-person-to-3-people scroll-triggered hero transformation.
 * Uses only 3 hero portrait assets:
 *   /images/hero-center.jpg
 *   /images/hero-left.jpg
 *   /images/hero-right.jpg
 */
export function RevolutHero() {
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setExpanded(window.scrollY > 90);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const triggerExpand = () => {
    window.scrollTo({ top: 180, behavior: "smooth" });
  };

  return (
    <section className="relative h-[175vh] min-h-[1180px] w-full bg-white">
      <div className="sticky top-0 h-[100dvh] w-full overflow-hidden">
        {/* Layer 1: Full-Bleed Sunlit Sky Portrait Background */}
        <div
          className="absolute inset-0 will-change-transform"
          style={{
            transform: expanded ? "scale(1)" : "scale(1.14)",
            transition: "transform 1000ms cubic-bezier(0.35, 0, 0, 1)",
          }}
        >
          <Image
            src="/images/hero-center.jpg"
            alt="Roommate standing under clear blue sky"
            fill
            priority
            unoptimized
            sizes="100vw"
            className="object-cover object-[50%_28%]"
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "linear-gradient(105deg, rgba(16, 46, 86, 0.34) 0%, rgba(16, 46, 86, 0.08) 48%, rgba(16, 46, 86, 0.16) 100%)",
            }}
          />
        </div>

        {/* Layer 2: Expanding White Backdrop Sheet */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-white will-change-[clip-path,opacity]"
          style={{
            opacity: expanded ? 1 : 0,
            clipPath: expanded
              ? "inset(0% 0% 0% 0% round 0px)"
              : "inset(37% 37% 0% 37% round 28px 28px 0px 0px)",
            transition:
              "clip-path 980ms cubic-bezier(0.35, 0, 0, 1), opacity 320ms ease",
          }}
        />

        {/* Layer 3: State 0 — Left-Aligned White Display Hero Copy */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 z-20 mx-auto max-w-[1200px] px-5 pt-24 sm:px-8 sm:pt-28"
          style={{
            opacity: expanded ? 0 : 1,
            transform: expanded ? "translateY(-190px)" : "translateY(0px)",
            transition:
              "transform 920ms cubic-bezier(0.35, 0, 0, 1), opacity 550ms ease",
          }}
        >
          <div className="max-w-xl">
            <h1 className="font-display text-[46px] font-bold leading-[0.98] tracking-[-0.038em] text-white sm:text-[68px] lg:text-[86px]">
              Split Bills &amp; Beyond
            </h1>
            <p className="mt-5 max-w-[420px] text-[15px] leading-relaxed text-white/92 sm:text-[17px]">
              Pool light bills, shared Wi-Fi, and house rent with your flatmates.
              The second everyone pays, your bill clears automatically.
            </p>
            <div className="pointer-events-auto mt-7 flex items-center gap-3">
              <Link href="/create" className="rumi-pill-dark px-7 py-3.5 text-[15px]">
                Start a Pot
              </Link>
              <button
                type="button"
                onClick={triggerExpand}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/35 bg-white/12 px-5 py-3.5 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-white/22"
              >
                <span>See how it splits</span>
                <ArrowDown size={15} weight="bold" />
              </button>
            </div>
          </div>
        </div>

        {/* Layer 4: State 1 — Centered Dark Display Header on White Canvas */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 z-20 mx-auto max-w-[760px] px-5 pt-[88px] text-center sm:pt-[96px]"
          style={{
            opacity: expanded ? 1 : 0,
            transform: expanded ? "translateY(0px)" : "translateY(42px)",
            transition:
              "transform 900ms cubic-bezier(0.35, 0, 0, 1) 140ms, opacity 620ms ease 140ms",
          }}
        >
          <h2 className="font-display text-[32px] font-bold leading-[1.04] tracking-[-0.035em] text-[#191C1F] sm:text-[48px] lg:text-[54px]">
            Your flat bills, reimagined
          </h2>
          <p className="mx-auto mt-3 max-w-[540px] text-sm leading-relaxed text-[#525860] sm:text-base">
            One person starts the pot. Roommates pay their share with card,
            transfer, OPay, or PalmPay — and the bill settles the instant it hits 100%.
          </p>
          <div className="pointer-events-auto mt-5 flex justify-center">
            <Link href="/create" className="rumi-pill-dark px-7 py-3 text-sm">
              Start a Pot
            </Link>
          </div>
        </div>

        {/* Layer 5: The 1-Person -> 3-People Card Transformation Stage */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end justify-center pb-6 sm:pb-10 lg:pb-12">
          <div className="relative flex items-center justify-center gap-3 sm:gap-5 lg:gap-7">
            {/* LEFT FLANKING CARD */}
            <div
              className="relative hidden aspect-[720/1016] w-[195px] overflow-hidden rounded-[24px] shadow-[0_20px_50px_rgba(25,28,31,0.16)] sm:block md:w-[222px] lg:w-[254px]"
              style={{
                opacity: expanded ? 1 : 0,
                transform: expanded
                  ? "translateX(0px) scale(0.92)"
                  : "translateX(84px) scale(0.8)",
                transition:
                  "transform 960ms cubic-bezier(0.35, 0, 0, 1) 140ms, opacity 520ms ease 160ms",
              }}
            >
              <Image
                src="/images/hero-left.jpg"
                alt="Roommate paying shared Wi-Fi share"
                fill
                unoptimized
                sizes="260px"
                className="object-cover object-center"
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    "linear-gradient(180deg, rgba(16,12,10,0.12) 0%, rgba(16,12,10,0.34) 55%, rgba(16,12,10,0.68) 100%)",
                }}
              />

              <div className="relative z-10 flex h-full flex-col justify-between p-4">
                <div className="h-4" />
                <div className="text-center text-white">
                  <div className="text-[11px] font-medium tracking-wide text-white/85">
                    Chidinma · Shared Wi-Fi
                  </div>
                  <div className="font-display tabular-nums mt-0.5 text-[28px] font-bold leading-none tracking-[-0.03em] lg:text-[32px]">
                    ₦4,000
                  </div>
                  <div className="mt-2.5 inline-flex items-center rounded-full bg-white px-3.5 py-1 text-[11px] font-semibold text-[#191C1F] shadow-sm">
                    Paid
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-2xl bg-white px-3 py-2.5 text-[#191C1F] shadow-md">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0075EB] text-white">
                      <WifiHigh size={14} weight="bold" />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-[11px] font-semibold leading-tight">
                        MTN 75GB Bundle
                      </div>
                      <div className="text-[10px] text-[#656B72]">OPay · Paid</div>
                    </div>
                  </div>
                  <span className="font-display tabular-nums shrink-0 text-[11px] font-bold">
                    -₦4,000
                  </span>
                </div>
              </div>
            </div>

            {/* CENTER HERO CARD */}
            <div
              className="relative aspect-[720/1016] w-[238px] overflow-hidden will-change-transform sm:w-[258px] lg:w-[282px]"
              style={{
                transformOrigin: "50% 100%",
                transform: expanded
                  ? "translateY(0px) scale(1)"
                  : "translateY(44px) scale(1.26)",
                borderRadius: expanded ? "24px" : "24px 24px 0px 0px",
                boxShadow: expanded
                  ? "0 24px 60px rgba(25, 28, 31, 0.2)"
                  : "none",
                border: expanded
                  ? "1px solid transparent"
                  : "1px solid rgba(255, 255, 255, 0.65)",
                borderBottom: expanded ? "1px solid transparent" : "none",
                transition:
                  "transform 1020ms cubic-bezier(0.35, 0, 0, 1), border-radius 900ms cubic-bezier(0.35, 0, 0, 1), border-color 450ms ease, box-shadow 700ms ease",
              }}
            >
              <div
                className="absolute inset-0"
                style={{
                  opacity: expanded ? 1 : 0,
                  transition: "opacity 420ms ease",
                }}
              >
                <Image
                  src="/images/hero-center.jpg"
                  alt="Mayfair Flat 4B Electricity Pot"
                  fill
                  unoptimized
                  sizes="300px"
                  className="object-cover object-[50%_20%]"
                />
                <div
                  className="absolute inset-0"
                  style={{
                    background:
                      "linear-gradient(180deg, rgba(16,32,56,0.06) 0%, rgba(16,32,56,0.22) 55%, rgba(16,32,56,0.52) 100%)",
                  }}
                />
              </div>

              <div className="relative z-10 flex h-full flex-col justify-between p-4">
                <div className="h-4" />
                <div className="text-center text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.28)]">
                  <div className="text-[11px] font-medium tracking-wide text-white/95">
                    Mayfair Flat 4B
                  </div>
                  <div className="font-display tabular-nums mt-0.5 text-[32px] font-bold leading-none tracking-[-0.03em] lg:text-[36px]">
                    ₦12,000
                  </div>
                  <div className="mt-2.5 inline-flex items-center gap-1 rounded-full bg-white px-4 py-1.5 text-[11px] font-semibold text-[#191C1F] shadow-sm">
                    <Lightning size={12} weight="fill" className="text-[#0075EB]" />
                    <span>Electricity Pot</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 divide-x divide-black/10 rounded-2xl bg-white px-2.5 py-2.5 text-[#191C1F] shadow-lg">
                  <div className="flex items-center justify-center gap-1.5 pr-1.5">
                    <ShieldCheck
                      size={15}
                      weight="fill"
                      className="shrink-0 text-[#0B7A43]"
                    />
                    <span className="text-[10px] font-bold leading-tight tracking-tight">
                      AUTO
                      <br />
                      PROTECTED
                    </span>
                  </div>
                  <div className="flex items-center justify-center gap-1.5 pl-1.5">
                    <CheckCircle
                      size={15}
                      weight="fill"
                      className="shrink-0 text-[#191C1F]"
                    />
                    <span className="text-[10px] font-bold leading-tight tracking-tight">
                      INSTANT
                      <br />
                      TOKEN
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT FLANKING CARD */}
            <div
              className="relative hidden aspect-[720/1016] w-[195px] overflow-hidden rounded-[24px] shadow-[0_20px_50px_rgba(25,28,31,0.16)] sm:block md:w-[222px] lg:w-[254px]"
              style={{
                opacity: expanded ? 1 : 0,
                transform: expanded
                  ? "translateX(0px) scale(0.92)"
                  : "translateX(-84px) scale(0.8)",
                transition:
                  "transform 960ms cubic-bezier(0.35, 0, 0, 1) 140ms, opacity 520ms ease 160ms",
              }}
            >
              <Image
                src="/images/hero-right.jpg"
                alt="Roommate paying house bills share"
                fill
                unoptimized
                sizes="260px"
                className="object-cover object-center"
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    "linear-gradient(180deg, rgba(10,16,12,0.1) 0%, rgba(10,16,12,0.34) 55%, rgba(10,16,12,0.72) 100%)",
                }}
              />

              <div className="relative z-10 flex h-full flex-col justify-between p-4">
                <div className="h-4" />
                <div className="text-center text-white">
                  <div className="text-[11px] font-medium tracking-wide text-white/85">
                    Seyi · House Bills
                  </div>
                  <div className="font-display tabular-nums mt-0.5 text-[28px] font-bold leading-none tracking-[-0.03em] lg:text-[32px]">
                    ₦4,000
                  </div>
                  <div className="mt-2.5 inline-flex items-center rounded-full bg-white px-3.5 py-1 text-[11px] font-semibold text-[#191C1F] shadow-sm">
                    Paid
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-2xl bg-white px-3 py-2.5 text-[#191C1F] shadow-md">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#191C1F] text-white">
                      <Bank size={14} weight="bold" />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-[11px] font-semibold leading-tight">
                        House bills
                      </div>
                      <div className="text-[10px] text-[#656B72]">Paid · Instant</div>
                    </div>
                  </div>
                  <span className="font-display tabular-nums shrink-0 text-[11px] font-bold">
                    -₦4,000
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
