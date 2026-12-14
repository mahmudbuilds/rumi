"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useQuery } from "convex/react";
import { Plus, TerminalWindow } from "@phosphor-icons/react";
import { api } from "../../convex/_generated/api";
import { JudgeSandboxDrawer } from "./JudgeSandboxDrawer";

export function Navbar() {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const recentLogs = useQuery(api.audit.listRecent, { limit: 15 });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() === "a" &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA" &&
        document.activeElement?.tagName !== "SELECT"
      ) {
        setDrawerOpen((prev) => !prev);
      }
      if (e.key === "Escape") {
        setDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[#EAEAEA] bg-[#F7F6F3]/90 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5">
          <div className="flex items-center gap-8">
            <Link
              href="/"
              className="font-serif text-[28px] leading-none tracking-[-0.03em] text-[#111111]"
            >
              rumi.
            </Link>
            <nav className="hidden items-center gap-6 text-sm sm:flex">
              <Link
                href="/"
                className={
                  pathname === "/"
                    ? "font-medium text-[#111111]"
                    : "text-[#787774] hover:text-[#111111]"
                }
              >
                Campus Pots
              </Link>
              <Link
                href="/new"
                className={
                  pathname === "/new"
                    ? "font-medium text-[#111111]"
                    : "text-[#787774] hover:text-[#111111]"
                }
              >
                Start a Pot
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="rumi-btn-secondary inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium"
            >
              <TerminalWindow weight="bold" className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Novac Audit</span>
              {recentLogs && recentLogs.length > 0 && (
                <span className="rounded-full bg-[#EDF3EC] px-1.5 py-0.5 font-mono text-[10px] text-[#346538]">
                  {recentLogs.length}
                </span>
              )}
              <kbd className="rumi-kbd hidden md:inline">A</kbd>
            </button>

            <Link
              href="/new"
              className="rumi-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium"
            >
              <Plus weight="bold" className="h-3.5 w-3.5" />
              New Pot
            </Link>
          </div>
        </div>
      </header>

      <JudgeSandboxDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
      />
    </>
  );
}
