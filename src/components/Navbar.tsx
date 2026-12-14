"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Show, UserButton } from "@clerk/nextjs";
import { Plus } from "@phosphor-icons/react";

const AUTH_ROUTES = ["/sign-in", "/sign-up", "/sso-callback"];

export function Navbar() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);

  const isAuthPage = AUTH_ROUTES.some((route) => pathname.startsWith(route));
  const isHomePage = pathname === "/";
  const isTransparentHeroNav = isHomePage && !scrolled;

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 80);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (isAuthPage) {
    return null;
  }

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 h-[72px] transition-all duration-300 ${
        isTransparentHeroNav
          ? "bg-transparent text-white"
          : "border-b border-black/[0.06] bg-white/88 text-[#191C1F] backdrop-blur-md"
      }`}
    >
      <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between px-5 sm:px-8">
        <div className="flex items-center gap-9">
          <Link
            href="/"
            className="font-display text-[26px] font-bold leading-none tracking-[-0.045em]"
          >
            rumi
          </Link>

          <nav
            className={`hidden items-center gap-7 text-sm font-medium md:flex ${
              isTransparentHeroNav ? "text-white/90" : "text-[#4D535B]"
            }`}
          >
            <Link
              href="/#pot-modes"
              className={`transition ${
                isTransparentHeroNav ? "hover:text-white" : "hover:text-[#191C1F]"
              }`}
            >
              Features
            </Link>
            <Link
              href="/#pots"
              className={`transition ${
                isTransparentHeroNav ? "hover:text-white" : "hover:text-[#191C1F]"
              }`}
            >
              Active Pots
            </Link>
            <Link
              href="/#security"
              className={`transition ${
                isTransparentHeroNav ? "hover:text-white" : "hover:text-[#191C1F]"
              }`}
            >
              Security
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <Show when="signed-out">
            <Link
              href="/sign-in"
              className={`rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap transition ${
                isTransparentHeroNav
                  ? "text-white hover:bg-white/15"
                  : "text-[#191C1F] hover:bg-black/5"
              }`}
            >
              Log in
            </Link>
            <Link
              href="/sign-up"
              className={`px-5 py-2.5 text-sm ${
                isTransparentHeroNav ? "rumi-pill-light" : "rumi-pill-dark"
              }`}
            >
              Sign up
            </Link>
          </Show>

          <Show when="signed-in">
            <Link
              href="/create"
              className={`px-5 py-2.5 text-sm ${
                isTransparentHeroNav ? "rumi-pill-light" : "rumi-pill-dark"
              }`}
            >
              <Plus size={15} weight="bold" />
              <span>Start a Pot</span>
            </Link>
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
