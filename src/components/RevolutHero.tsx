"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import {
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import {
  ArrowDown,
  Bank,
  CheckCircle,
  Lightning,
  ShieldCheck,
  WifiHigh,
} from "@phosphor-icons/react";

/**
 * Revolut-inspired 1-person-to-3-people scroll-driven hero transformation.
 * Driven continuously by scroll progress + critically-damped spring physics
 * using strictly GPU-composited transform & opacity properties.
 */
export function RevolutHero() {
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const [expandedInteractive, setExpandedInteractive] = useState(false);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });

  // Critically-damped spring smooths discrete mouse-wheel ticks & touch momentum
  // without introducing overshoot or sluggish lag.
  const springProgress = useSpring(scrollYProgress, {
    stiffness: 170,
    damping: 30,
    mass: 0.25,
    restDelta: 0.0005,
  });

  const progress = prefersReducedMotion ? scrollYProgress : springProgress;

  useMotionValueEvent(progress, "change", (latest) => {
    const next = latest > 0.38;
    setExpandedInteractive((prev) => (prev === next ? prev : next));
  });

  // Layer 1: Full-bleed sky portrait — subtle zoom-out & fade as white canvas takes over
  const bgScale = useTransform(
    progress,
    [0, 0.65],
    prefersReducedMotion ? [1, 1] : [1.1, 1],
  );
  const bgOpacity = useTransform(progress, [0.16, 0.56], [1, 0]);

  // Layer 2: White backdrop canvas — GPU-only opacity & gentle vertical lift (no clip-path jank)
  const whiteBackdropOpacity = useTransform(progress, [0.14, 0.48], [0, 1]);
  const whiteBackdropY = useTransform(
    progress,
    [0.1, 0.52],
    prefersReducedMotion ? ["0%", "0%"] : ["14%", "0%"],
  );

  // Layer 3: State 0 copy (left-aligned hero)
  const heroCopyOpacity = useTransform(progress, [0, 0.3], [1, 0]);
  const heroCopyY = useTransform(
    progress,
    [0, 0.38],
    prefersReducedMotion ? [0, 0] : [0, -56],
  );

  // Layer 4: State 1 copy (centered headline on white)
  const expandedCopyOpacity = useTransform(progress, [0.34, 0.66], [0, 1]);
  const expandedCopyY = useTransform(
    progress,
    [0.34, 0.68],
    prefersReducedMotion ? [0, 0] : [30, 0],
  );

  // Layer 5: Center card choreography — strictly transform & opacity layers
  const centerCardScale = useTransform(
    progress,
    [0, 0.68],
    prefersReducedMotion ? [1, 1] : [1.05, 1],
  );
  const centerCardY = useTransform(
    progress,
    [0, 0.68],
    prefersReducedMotion ? [0, 0] : [10, 0],
  );
  const centerPhotoOpacity = useTransform(progress, [0.12, 0.44], [0, 1]);
  const centerGlassBorderOpacity = useTransform(progress, [0.1, 0.36], [1, 0]);
  const centerShadowOpacity = useTransform(progress, [0.22, 0.58], [0, 1]);

  // Flanking cards — slide smoothly out from behind center card on BOTH mobile & desktop
  const leftCardOpacity = useTransform(progress, [0.24, 0.62], [0, 1]);
  const leftCardX = useTransform(
    progress,
    [0.2, 0.7],
    prefersReducedMotion ? [0, 0] : [76, 0],
  );
  const leftCardScale = useTransform(
    progress,
    [0.2, 0.7],
    prefersReducedMotion ? [0.94, 0.94] : [0.84, 0.94],
  );
  const leftCardRotate = useTransform(
    progress,
    [0.2, 0.7],
    prefersReducedMotion ? [0, 0] : [3, 0],
  );

  const rightCardOpacity = useTransform(progress, [0.24, 0.62], [0, 1]);
  const rightCardX = useTransform(
    progress,
    [0.2, 0.7],
    prefersReducedMotion ? [0, 0] : [-76, 0],
  );
  const rightCardScale = useTransform(
    progress,
    [0.2, 0.7],
    prefersReducedMotion ? [0.94, 0.94] : [0.84, 0.94],
  );
  const rightCardRotate = useTransform(
    progress,
    [0.2, 0.7],
    prefersReducedMotion ? [0, 0] : [-3, 0],
  );

  const triggerExpand = () => {
    const section = sectionRef.current;
    if (!section) return;
    const travel = Math.max(0, section.offsetHeight - window.innerHeight);
    const targetTop = section.offsetTop + travel * 0.76;
    window.scrollTo({
      top: targetTop,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  };

  return (
    <section
      ref={sectionRef}
      className="relative h-[185svh] w-full bg-white sm:h-[205vh]"
    >
      <div className="sticky top-0 h-[100dvh] w-full overflow-hidden bg-[#5584b1]">
        {/* Layer 1: Full-Bleed Sunlit Sky Portrait Background */}
        <motion.div
          className="absolute inset-0 will-change-transform"
          style={{ scale: bgScale, opacity: bgOpacity }}
        >
          <Image
            src="/images/hero-center.jpg"
            alt="Roommate standing under clear blue sky"
            fill
            priority
            unoptimized
            sizes="100vw"
            className="object-cover object-[50%_22%] sm:object-[50%_26%]"
          />
          {/* Dual scrim for crisp white copy contrast at top and subtle depth at bottom */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "linear-gradient(180deg, rgba(13, 35, 66, 0.44) 0%, rgba(13, 35, 66, 0.18) 38%, rgba(13, 35, 66, 0.08) 62%, rgba(13, 35, 66, 0.36) 100%)",
            }}
          />
          <div
            className="pointer-events-none absolute inset-0 hidden sm:block"
            style={{
              background:
                "linear-gradient(105deg, rgba(14, 42, 78, 0.32) 0%, rgba(14, 42, 78, 0.04) 50%, rgba(14, 42, 78, 0.14) 100%)",
            }}
          />
        </motion.div>

        {/* Layer 2: Rising White Canvas Sheet (GPU-only transform + opacity) */}
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-white will-change-transform"
          style={{
            opacity: whiteBackdropOpacity,
            y: whiteBackdropY,
          }}
        />

        {/* Foreground Stage: Centered flex column on mobile keeps copy and cards tightly paired without overlap; absolute top copy on sm+ keeps cards anchored cleanly inside 100dvh */}
        <div className="relative z-10 flex h-full flex-col justify-center gap-5 pt-[calc(env(safe-area-inset-top)+72px)] pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:block sm:pt-0 sm:pb-0">
          {/* Top Copy Zone (State 0 & State 1) */}
          <div className="relative shrink-0 sm:absolute sm:inset-x-0 sm:top-0 sm:z-20 sm:pt-[92px] lg:pt-[102px]">
            {/* State 0: Left-Aligned White Display Hero Copy */}
            <motion.div
              aria-hidden={expandedInteractive}
              className={`mx-auto max-w-[1200px] px-5 sm:px-8 ${
                expandedInteractive ? "pointer-events-none" : "pointer-events-auto"
              }`}
              style={{
                opacity: heroCopyOpacity,
                y: heroCopyY,
              }}
            >
              <div className="max-w-xl">
                <h1 className="font-display text-[clamp(2.35rem,10.5vw,5rem)] font-bold leading-[0.98] tracking-[-0.038em] text-white">
                  Split Bills &amp; Beyond
                </h1>
                <p className="mt-3 max-w-[390px] text-[14.5px] leading-[1.48] text-white/95 sm:mt-4 sm:max-w-[420px] sm:text-[16.5px]">
                  Pool light bills, shared Wi-Fi, and house rent with your
                  flatmates. The second everyone pays, your bill clears
                  automatically.
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-2.5 sm:mt-6 sm:gap-3">
                  <Link
                    href="/create"
                    tabIndex={expandedInteractive ? -1 : 0}
                    className="rumi-pill-dark px-5 py-2.5 text-[14px] sm:px-7 sm:py-3.5 sm:text-[15px]"
                  >
                    Start a Pot
                  </Link>
                  <button
                    type="button"
                    tabIndex={expandedInteractive ? -1 : 0}
                    onClick={triggerExpand}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/35 bg-white/14 px-4 py-2.5 text-[13.5px] font-semibold text-white backdrop-blur-md transition-[background-color,transform] duration-200 ease-[var(--rumi-ease)] active:scale-[0.97] sm:px-5 sm:py-3.5 sm:text-sm [@media(hover:hover)]:hover:bg-white/24"
                  >
                    <span>See how it splits</span>
                    <ArrowDown size={15} weight="bold" />
                  </button>
                </div>
              </div>
            </motion.div>

            {/* State 1: Centered Dark Display Header on White Canvas */}
            <motion.div
              aria-hidden={!expandedInteractive}
              className={`absolute inset-0 mx-auto flex max-w-[760px] flex-col justify-center px-5 text-center sm:inset-x-0 sm:top-0 sm:bottom-auto sm:block sm:px-8 sm:pt-[86px] lg:pt-[94px] ${
                expandedInteractive ? "pointer-events-auto" : "pointer-events-none"
              }`}
              style={{
                opacity: expandedCopyOpacity,
                y: expandedCopyY,
              }}
            >
              <h2 className="font-display text-[clamp(1.75rem,7vw,3.25rem)] font-bold leading-[1.04] tracking-[-0.035em] text-[#191C1F]">
                Your flat bills, reimagined
              </h2>
              <p className="mx-auto mt-2.5 max-w-[520px] text-[13.5px] leading-relaxed text-[#525860] sm:mt-3 sm:text-base">
                One person starts the pot. Roommates pay their share with card,
                transfer, OPay, or PalmPay — and the bill settles the instant it
                hits 100%.
              </p>
              <div className="mt-4 flex justify-center sm:mt-5">
                <Link
                  href="/create"
                  tabIndex={expandedInteractive ? 0 : -1}
                  className="rumi-pill-dark px-6 py-2.5 text-sm sm:px-7 sm:py-3"
                >
                  Start a Pot
                </Link>
              </div>
            </motion.div>
          </div>

          {/* Bottom Card Stage: Responsive 1-to-3 Roommate Card Transformation */}
          <div className="pointer-events-none relative flex shrink-0 items-end justify-center sm:absolute sm:inset-x-0 sm:bottom-0 sm:z-10 sm:pb-6 lg:pb-8">
            <div className="relative flex items-end justify-center gap-2.5 sm:gap-5 lg:gap-7">
              {/* LEFT FLANKING CARD (Visible on mobile as a crisp edge-peek & full on tablet/desktop) */}
              <motion.div
                className="relative h-[min(39dvh,328px)] w-[min(45vw,182px)] shrink-0 overflow-hidden rounded-[22px] shadow-[0_18px_44px_rgba(25,28,31,0.16)] will-change-transform sm:h-[min(41dvh,332px)] sm:w-auto sm:aspect-[720/1016] sm:rounded-[24px] lg:h-[min(43dvh,364px)]"
                style={{
                  opacity: leftCardOpacity,
                  x: leftCardX,
                  scale: leftCardScale,
                  rotate: leftCardRotate,
                }}
              >
                <Image
                  src="/images/hero-left.jpg"
                  alt="Roommate paying shared Wi-Fi share"
                  fill
                  unoptimized
                  sizes="(max-width: 640px) 180px, 260px"
                  className="object-cover object-center"
                />
                <div
                  className="absolute inset-0"
                  style={{
                    background:
                      "linear-gradient(180deg, rgba(16,12,10,0.12) 0%, rgba(16,12,10,0.34) 55%, rgba(16,12,10,0.72) 100%)",
                  }}
                />

                <div className="relative z-10 flex h-full flex-col justify-between p-2.5 sm:p-4">
                  <div className="h-1 sm:h-4" />
                  <div className="text-center text-white">
                    <div className="text-[10px] font-medium tracking-wide text-white/90 sm:text-[11px]">
                      Chidinma · Wi-Fi
                    </div>
                    <div className="font-display tabular-nums mt-0.5 text-[22px] font-bold leading-none tracking-[-0.03em] sm:text-[28px] lg:text-[32px]">
                      ₦4,000
                    </div>
                    <div className="mt-1.5 inline-flex items-center rounded-full bg-white px-3 py-0.5 text-[10px] font-semibold text-[#191C1F] shadow-sm sm:mt-2.5 sm:px-3.5 sm:py-1 sm:text-[11px]">
                      Paid
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-1.5 rounded-xl bg-white px-2.5 py-1.5 text-[#191C1F] shadow-md sm:gap-2 sm:rounded-2xl sm:px-3 sm:py-2.5">
                    <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0075EB] text-white sm:h-7 sm:w-7">
                        <WifiHigh size={13} weight="bold" />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-[10px] font-semibold leading-tight sm:text-[11px]">
                          MTN 75GB
                        </div>
                        <div className="truncate text-[9px] text-[#656B72] sm:text-[10px]">
                          OPay · Paid
                        </div>
                      </div>
                    </div>
                    <span className="font-display tabular-nums shrink-0 text-[10px] font-bold sm:text-[11px]">
                      -₦4k
                    </span>
                  </div>
                </div>
              </motion.div>

              {/* CENTER HERO CARD */}
              <motion.div
                className="relative z-10 h-[min(44dvh,368px)] w-[min(65vw,258px)] shrink-0 will-change-transform sm:h-[min(45dvh,368px)] sm:w-auto sm:aspect-[720/1016] lg:h-[min(47dvh,396px)]"
                style={{
                  transformOrigin: "50% 100%",
                  scale: centerCardScale,
                  y: centerCardY,
                }}
              >
                {/* GPU-composited shadow halo layer (avoids animating box-shadow directly) */}
                <motion.div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-[24px] shadow-[0_24px_60px_rgba(25,28,31,0.22)]"
                  style={{ opacity: centerShadowOpacity }}
                />

                {/* Card Content Mask */}
                <div className="relative h-full w-full overflow-hidden rounded-[22px] sm:rounded-[24px]">
                  {/* Glass outline frame visible only in State 0 (fades via opacity) */}
                  <motion.div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-20 rounded-[22px] border border-white/60 bg-black/[0.08] sm:rounded-[24px]"
                    style={{ opacity: centerGlassBorderOpacity }}
                  />

                  {/* Framed Portrait Image (fades in smoothly as white sheet rises) */}
                  <motion.div
                    className="absolute inset-0"
                    style={{ opacity: centerPhotoOpacity }}
                  >
                    <Image
                      src="/images/hero-center.jpg"
                      alt="Shared Electricity Pot"
                      fill
                      unoptimized
                      sizes="(max-width: 640px) 250px, 310px"
                      className="object-cover object-[50%_20%]"
                    />
                    <div
                      className="absolute inset-0"
                      style={{
                        background:
                          "linear-gradient(180deg, rgba(16,32,56,0.08) 0%, rgba(16,32,56,0.24) 55%, rgba(16,32,56,0.56) 100%)",
                      }}
                    />
                  </motion.div>

                  {/* Card Foreground Content */}
                  <div className="relative z-10 flex h-full flex-col justify-between p-3 sm:p-4">
                    <div className="h-0.5 sm:h-4" />

                    <div className="text-center text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.34)]">
                      <div className="text-[11px] font-medium tracking-wide text-white/95">
                        Shared Electricity
                      </div>
                      <div className="font-display tabular-nums mt-0.5 text-[28px] font-bold leading-none tracking-[-0.03em] sm:text-[32px] lg:text-[36px]">
                        ₦12,000
                      </div>
                      <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-white px-3.5 py-1 text-[11px] font-semibold text-[#191C1F] shadow-sm sm:mt-2.5 sm:px-4 sm:py-1.5">
                        <Lightning
                          size={12}
                          weight="fill"
                          className="text-[#0075EB]"
                        />
                        <span>Electricity Pot</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 divide-x divide-black/10 rounded-xl bg-white px-2 py-2 text-[#191C1F] shadow-lg sm:rounded-2xl sm:px-2.5 sm:py-2.5">
                      <div className="flex items-center justify-center gap-1.5 pr-1 sm:pr-1.5">
                        <ShieldCheck
                          size={14}
                          weight="fill"
                          className="shrink-0 text-[#0B7A43]"
                        />
                        <span className="text-[9.5px] font-bold leading-tight tracking-tight sm:text-[10px]">
                          AUTO
                          <br />
                          PROTECTED
                        </span>
                      </div>
                      <div className="flex items-center justify-center gap-1.5 pl-1 sm:pl-1.5">
                        <CheckCircle
                          size={14}
                          weight="fill"
                          className="shrink-0 text-[#191C1F]"
                        />
                        <span className="text-[9.5px] font-bold leading-tight tracking-tight sm:text-[10px]">
                          INSTANT
                          <br />
                          TOKEN
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>

              {/* RIGHT FLANKING CARD */}
              <motion.div
                className="relative h-[min(39dvh,328px)] w-[min(45vw,182px)] shrink-0 overflow-hidden rounded-[22px] shadow-[0_18px_44px_rgba(25,28,31,0.16)] will-change-transform sm:h-[min(41dvh,332px)] sm:w-auto sm:aspect-[720/1016] sm:rounded-[24px] lg:h-[min(43dvh,364px)]"
                style={{
                  opacity: rightCardOpacity,
                  x: rightCardX,
                  scale: rightCardScale,
                  rotate: rightCardRotate,
                }}
              >
                <Image
                  src="/images/hero-right.jpg"
                  alt="Roommate paying house bills share"
                  fill
                  unoptimized
                  sizes="(max-width: 640px) 180px, 260px"
                  className="object-cover object-center"
                />
                <div
                  className="absolute inset-0"
                  style={{
                    background:
                      "linear-gradient(180deg, rgba(10,16,12,0.12) 0%, rgba(10,16,12,0.34) 55%, rgba(10,16,12,0.74) 100%)",
                  }}
                />

                <div className="relative z-10 flex h-full flex-col justify-between p-2.5 sm:p-4">
                  <div className="h-2 sm:h-4" />
                  <div className="text-center text-white">
                    <div className="text-[10px] font-medium tracking-wide text-white/90 sm:text-[11px]">
                      Seyi · House Bills
                    </div>
                    <div className="font-display tabular-nums mt-0.5 text-[22px] font-bold leading-none tracking-[-0.03em] sm:text-[28px] lg:text-[32px]">
                      ₦4,000
                    </div>
                    <div className="mt-2 inline-flex items-center rounded-full bg-white px-3 py-0.5 text-[10px] font-semibold text-[#191C1F] shadow-sm sm:mt-2.5 sm:px-3.5 sm:py-1 sm:text-[11px]">
                      Paid
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-1.5 rounded-xl bg-white px-2.5 py-2 text-[#191C1F] shadow-md sm:gap-2 sm:rounded-2xl sm:px-3 sm:py-2.5">
                    <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#191C1F] text-white sm:h-7 sm:w-7">
                        <Bank size={13} weight="bold" />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-[10px] font-semibold leading-tight sm:text-[11px]">
                          House bills
                        </div>
                        <div className="truncate text-[9px] text-[#656B72] sm:text-[10px]">
                          Paid · Instant
                        </div>
                      </div>
                    </div>
                    <span className="font-display tabular-nums shrink-0 text-[10px] font-bold sm:text-[11px]">
                      -₦4k
                    </span>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
