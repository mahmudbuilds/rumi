"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Show, UserButton } from "@clerk/nextjs";
import { ArrowRight, Plus } from "@phosphor-icons/react";

const AUTH_ROUTES = ["/sign-in", "/sign-up", "/sso-callback"];

const LANDING_NAV_LINKS = [
  { href: "/#pot-modes", label: "Features" },
  { href: "/#security", label: "Security" },
  { href: "/pots", label: "Explore Pots" },
];

const APP_NAV_LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/households", label: "Households" },
  { href: "/pots", label: "Pots" },
  { href: "/account", label: "Account" },
];

export function Navbar() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);

  const isAuthPage = AUTH_ROUTES.some((route) => pathname.startsWith(route));
  const isHomePage = pathname === "/";
  const isCreatePage = pathname.startsWith("/create");
  const isTransparentHeroNav = isHomePage && !scrolled;

  useEffect(() => {
    const onScroll = () => {
      const threshold = isHomePage
        ? Math.min(220, Math.max(96, window.innerHeight * 0.22))
        : 24;
      setScrolled(window.scrollY > threshold);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [isHomePage]);

  if (isAuthPage) {
    return null;
  }

  const navLinks = isHomePage ? LANDING_NAV_LINKS : APP_NAV_LINKS;

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 pt-[env(safe-area-inset-top)] transition-[background-color,color,border-color] duration-300 ease-[var(--rumi-ease)] ${
        isTransparentHeroNav
          ? "border-b border-transparent bg-transparent text-white"
          : "border-b border-black/[0.06] bg-white/92 text-[#191C1F] backdrop-blur-md"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-4 sm:h-[72px] sm:px-8">
        <div className="flex items-center gap-9">
          <Link
            href={isHomePage ? "/" : "/dashboard"}
            className="font-display text-[24px] font-bold leading-none tracking-[-0.045em] sm:text-[26px]"
          >
            rumi
          </Link>

          <nav
            className={`hidden items-center gap-7 text-sm font-medium md:flex ${
              isTransparentHeroNav ? "text-white/90" : "text-[#4D535B]"
            }`}
          >
            {navLinks.map((item) => {
              const active =
                !isHomePage &&
                ((item.href === "/dashboard" &&
                  pathname.startsWith("/dashboard")) ||
                  (item.href === "/households" &&
                    pathname.startsWith("/households")) ||
                  (item.href === "/pots" &&
                    (pathname === "/pots" || pathname.startsWith("/pot/"))) ||
                  (item.href === "/account" &&
                    pathname.startsWith("/account")));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`transition-colors duration-200 ${
                    active
                      ? "font-semibold text-[#191C1F]"
                      : isTransparentHeroNav
                        ? "hover:text-white"
                        : "hover:text-[#191C1F]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-3">
          <Show when="signed-out">
            <Link
              href="/sign-in"
              className={`inline-flex min-h-[40px] items-center justify-center rounded-full px-3 text-[13.5px] font-semibold whitespace-nowrap transition-[background-color,color,transform] duration-200 active:scale-[0.97] sm:min-h-[44px] sm:px-4 sm:text-sm ${
                isTransparentHeroNav
                  ? "text-white [@media(hover:hover)]:hover:bg-white/15"
                  : "text-[#191C1F] [@media(hover:hover)]:hover:bg-black/5"
              }`}
            >
              Log in
            </Link>
            <Link
              href="/sign-up"
              className={`min-h-[40px] px-4 py-2 text-[13.5px] sm:min-h-[44px] sm:px-5 sm:py-2.5 sm:text-sm ${
                isTransparentHeroNav ? "rumi-pill-light" : "rumi-pill-dark"
              }`}
            >
              Sign up
            </Link>
          </Show>

          <Show when="signed-in">
            {isHomePage ? (
              <Link
                href="/dashboard"
                className={`min-h-[40px] px-4 py-2 text-[13px] sm:min-h-[44px] sm:px-5 sm:py-2.5 sm:text-sm ${
                  isTransparentHeroNav ? "rumi-pill-light" : "rumi-pill-dark"
                }`}
              >
                <span>Dashboard</span>
                <ArrowRight size={14} weight="bold" />
              </Link>
            ) : !isCreatePage ? (
              <Link
                href="/create"
                className="rumi-pill-dark hidden min-h-[44px] px-5 py-2.5 text-sm md:inline-flex"
              >
                <Plus size={14} weight="bold" />
                <span>Start a Pot</span>
              </Link>
            ) : null}
            <UserButton
              appearance={{
                elements: {
                  avatarBox: "h-9 w-9 ring-2 ring-white/40",
                },
              }}
            />
          </Show>
        </div>
      </div>
    </header>
  );
}
