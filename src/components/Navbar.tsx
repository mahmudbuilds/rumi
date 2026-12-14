"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Plus, TerminalWindow } from "@phosphor-icons/react";
import { JudgeAuditDrawer } from "./JudgeAuditDrawer";

export function Navbar() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [novacMode, setNovacMode] = useState<"test" | "live" | "unconfigured">(
    "unconfigured",
  );

  useEffect(() => {
    let active = true;
    fetch("/api/novac/status")
      .then((res) => res.json())
      .then((data: { mode?: "test" | "live" | "unconfigured" }) => {
        if (active && data.mode) {
          setNovacMode(data.mode);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[#EAEAEA] bg-[#F7F6F3]/90 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              href="/"
              className="font-serif text-[26px] leading-none tracking-[-0.03em] text-[#111111]"
            >
              rumi<span className="text-[#787774]">.</span>
            </Link>
            <nav className="hidden items-center gap-5 text-xs font-medium text-[#787774] sm:flex">
              <Link href="/#live-pots" className="transition hover:text-[#111111]">
                Active Pots
              </Link>
              <Link href="/#how-it-works" className="transition hover:text-[#111111]">
                How It Works
              </Link>
              <span className="rounded-full bg-[#E1F3FE] px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.06em] text-[#1F6C9F]">
                OAU Campus • Novac
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#EAEAEA] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#111111] transition hover:border-[#D4D4D0] active:scale-[0.98]"
            >
              <TerminalWindow size={14} weight="bold" />
              <span className="hidden sm:inline">Audit Log</span>
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  novacMode === "unconfigured"
                    ? "bg-[#956400]"
                    : "bg-[#346538]"
                }`}
              />
            </button>

            <Link
              href="/new"
              className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#111111] px-3.5 py-1.5 text-xs font-medium text-[#FFFFFF] transition hover:bg-[#333333] active:scale-[0.98]"
            >
              <Plus size={14} weight="bold" />
              <span>New Pot</span>
            </Link>
          </div>
        </div>
      </header>

      <JudgeAuditDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        novacMode={novacMode}
      />
    </>
  );
}
