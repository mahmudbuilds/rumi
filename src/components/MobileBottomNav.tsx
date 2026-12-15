"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGroup, motion } from "motion/react";
import {
  House,
  HouseLine,
  Plus,
  SquaresFour,
  UserCircle,
} from "@phosphor-icons/react";

const HIDDEN_ROUTES = ["/sign-in", "/sign-up", "/sso-callback"];

const DOCK_ITEMS = [
  {
    id: "dashboard",
    label: "Home",
    href: "/dashboard",
    icon: House,
    isActive: (pathname: string) => pathname.startsWith("/dashboard"),
  },
  {
    id: "households",
    label: "Flats",
    href: "/households",
    icon: HouseLine,
    isActive: (pathname: string) => pathname.startsWith("/households"),
  },
  {
    id: "pots",
    label: "Pots",
    href: "/pots",
    icon: SquaresFour,
    isActive: (pathname: string) =>
      pathname === "/pots" || pathname.startsWith("/pot/"),
  },
  {
    id: "account",
    label: "Account",
    href: "/account",
    icon: UserCircle,
    isActive: (pathname: string) => pathname.startsWith("/account"),
  },
] as const;

export function MobileBottomNav() {
  const pathname = usePathname();

  // Keep the landing page ("/") and auth screens completely free of the app dock
  if (
    pathname === "/" ||
    HIDDEN_ROUTES.some((route) => pathname.startsWith(route))
  ) {
    return null;
  }

  const isCreateActive = pathname.startsWith("/create");

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(0.85rem,env(safe-area-inset-bottom))] md:hidden">
      <div className="pointer-events-auto mx-auto flex max-w-[360px] items-center justify-center gap-2.5">
        {/* Main Floating Liquid-Glass Pill Dock */}
        <LayoutGroup id="rumi-mobile-bottom-nav">
          <nav
            aria-label="App mobile navigation"
            className="grid flex-1 grid-cols-4 items-center rounded-full border border-white/22 p-1.5 backdrop-blur-2xl backdrop-saturate-[180%]"
            style={{
              background:
                "linear-gradient(180deg, rgba(36, 40, 47, 0.78) 0%, rgba(16, 18, 22, 0.88) 100%)",
              boxShadow:
                "inset 0 1px 0 rgba(255, 255, 255, 0.36), inset 0 -1px 0 rgba(0, 0, 0, 0.28), 0 14px 36px rgba(10, 12, 16, 0.34)",
            }}
          >
            {DOCK_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = item.isActive(pathname);
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className="relative flex h-[50px] flex-col items-center justify-center gap-0.5 rounded-full transition-transform duration-150 ease-[var(--rumi-ease-snappy)] active:scale-[0.94]"
                >
                  {active && (
                    <motion.span
                      layoutId="rumi-bottom-nav-active"
                      transition={{
                        type: "spring",
                        stiffness: 430,
                        damping: 32,
                      }}
                      className="absolute inset-0 rounded-full border border-white/25"
                      style={{
                        background:
                          "linear-gradient(180deg, rgba(255, 255, 255, 0.22) 0%, rgba(255, 255, 255, 0.1) 100%)",
                        boxShadow:
                          "inset 0 1px 0 rgba(255, 255, 255, 0.44), 0 4px 12px rgba(0, 0, 0, 0.22)",
                      }}
                    />
                  )}
                  <Icon
                    size={20}
                    weight={active ? "fill" : "bold"}
                    className={`relative z-10 transition-colors duration-200 ${
                      active ? "text-[#54A8FF]" : "text-white/80"
                    }`}
                  />
                  <span
                    className={`relative z-10 font-display text-[10.5px] font-semibold leading-none tracking-[-0.01em] transition-colors duration-200 ${
                      active ? "text-white" : "text-white/75"
                    }`}
                  >
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </nav>
        </LayoutGroup>

        {/* Detached Floating Circular Quick-Create Action Button */}
        <Link
          href="/create"
          aria-label="Start a Pot"
          aria-current={isCreateActive ? "page" : undefined}
          className="flex h-[62px] w-[62px] shrink-0 items-center justify-center rounded-full border border-white/26 text-white backdrop-blur-2xl backdrop-saturate-[180%] transition-transform duration-150 ease-[var(--rumi-ease-snappy)] active:scale-[0.92]"
          style={{
            background: isCreateActive
              ? "linear-gradient(180deg, #1E8BFF 0%, #0066D6 100%)"
              : "linear-gradient(180deg, rgba(40, 44, 52, 0.84) 0%, rgba(16, 18, 22, 0.92) 100%)",
            boxShadow:
              "inset 0 1px 0 rgba(255, 255, 255, 0.44), inset 0 -1px 0 rgba(0, 0, 0, 0.28), 0 14px 36px rgba(10, 12, 16, 0.36)",
          }}
        >
          <Plus size={24} weight="bold" />
        </Link>
      </div>
    </div>
  );
}
