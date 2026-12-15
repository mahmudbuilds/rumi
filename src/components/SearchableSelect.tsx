"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  CaretUpDown,
  Check,
  MagnifyingGlass,
  X,
} from "@phosphor-icons/react";

export interface SearchableOption {
  value: string;
  label: string;
  subtitle?: string;
  keywords?: string;
}

interface SearchableSelectProps {
  options: SearchableOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  quickPicks?: string[];
  loading?: boolean;
  countLabel?: string;
  ariaLabel?: string;
}

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = "Select an option...",
  searchPlaceholder = "Search...",
  emptyText = "No matching results",
  quickPicks,
  loading = false,
  countLabel,
  ariaLabel,
}: SearchableSelectProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value],
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    const tokens = q.split(/\s+/).filter(Boolean);
    return options.filter((opt) => {
      const haystack =
        `${opt.label} ${opt.subtitle ?? ""} ${opt.keywords ?? ""}`.toLowerCase();
      return tokens.every((token) => haystack.includes(token));
    });
  }, [options, query]);

  const resolvedQuickPicks = useMemo(() => {
    if (!quickPicks || quickPicks.length === 0) return [];
    const matched: SearchableOption[] = [];
    for (const hint of quickPicks) {
      const lower = hint.toLowerCase();
      const found = options.find(
        (opt) =>
          opt.value.toLowerCase() === lower ||
          opt.label.toLowerCase().includes(lower),
      );
      if (found && !matched.some((item) => item.value === found.value)) {
        matched.push(found);
      }
    }
    return matched;
  }, [options, quickPicks]);

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (event: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("touchstart", handleOutsideClick, { passive: true });
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("touchstart", handleOutsideClick);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 30);
      return () => clearTimeout(timer);
    }
  }, [open]);

  const handleSelect = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
    setQuery("");
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length > 0 ? (prev + 1) % filteredOptions.length : 0,
      );
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length > 0
          ? (prev - 1 + filteredOptions.length) % filteredOptions.length
          : 0,
      );
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      const target = filteredOptions[highlightedIndex] ?? filteredOptions[0];
      if (target) handleSelect(target.value);
    }
  };

  return (
    <div ref={containerRef} className="relative" onKeyDown={handleKeyDown}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={loading}
        onClick={() => {
          setHighlightedIndex(0);
          setOpen((prev) => !prev);
        }}
        className={`rumi-input flex items-center justify-between gap-2 text-left transition-colors ${
          open ? "border-[#191C1F] bg-white ring-[3px] ring-[#191C1F]/8" : ""
        }`}
      >
        <span
          className={`min-w-0 truncate ${
            selectedOption ? "font-medium text-[#191C1F]" : "text-[#7C848D]"
          }`}
        >
          {loading
            ? "Loading options..."
            : selectedOption
              ? selectedOption.label
              : placeholder}
        </span>
        <CaretUpDown
          size={16}
          weight="bold"
          className="shrink-0 text-[#656B72]"
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.99 }}
            transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
            className="absolute inset-x-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-2xl border border-black/12 bg-white shadow-[0_18px_48px_rgba(25,28,31,0.16)]"
          >
            {/* Sticky Search Input */}
            <div className="border-b border-black/[0.06] bg-white p-2.5">
              <div className="relative">
                <MagnifyingGlass
                  size={15}
                  weight="bold"
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#656B72]"
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  inputMode="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setHighlightedIndex(0);
                  }}
                  placeholder={searchPlaceholder}
                  className="w-full rounded-xl border border-black/10 bg-[#F5F6F8] py-2 pl-9 pr-8 text-sm text-[#191C1F] outline-none transition-colors placeholder:text-[#7C848D] focus:border-[#191C1F] focus:bg-white sm:text-xs"
                />
                {query && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => {
                      setQuery("");
                      setHighlightedIndex(0);
                      searchInputRef.current?.focus();
                    }}
                    className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[#656B72] hover:bg-black/5 hover:text-[#191C1F]"
                  >
                    <X size={12} weight="bold" />
                  </button>
                )}
              </div>

              {/* Popular Quick-Pick Chips */}
              {!query.trim() && resolvedQuickPicks.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {resolvedQuickPicks.map((item) => {
                    const active = item.value === value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => handleSelect(item.value)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          active
                            ? "bg-[#191C1F] text-white"
                            : "bg-[#F5F6F8] text-[#191C1F] hover:bg-black/10"
                        }`}
                      >
                        {item.label
                          .replace(/\s*\([^)]*\)/g, "")
                          .replace(/\s*Microfinance Bank/i, "")
                          .replace(/\s*Digital Services/i, "")
                          .replace(/\s*of Nigeria/i, "")}
                      </button>
                    );
                  })}
                </div>
              )}

              {countLabel && (
                <div className="mt-2 flex items-center justify-between px-0.5 text-[10.5px] font-medium text-[#656B72]">
                  <span>
                    {query.trim()
                      ? `${filteredOptions.length} matching`
                      : `${options.length} ${countLabel}`}
                  </span>
                  <span>A–Z</span>
                </div>
              )}
            </div>

            {/* Scrollable Alphabetical List */}
            <div
              role="listbox"
              className="max-h-64 overflow-y-auto overscroll-contain p-1.5"
            >
              {filteredOptions.length === 0 ? (
                <div className="px-3 py-6 text-center text-xs text-[#656B72]">
                  {emptyText}
                </div>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === highlightedIndex;
                  return (
                    <button
                      key={`${opt.value}-${opt.label}`}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onClick={() => handleSelect(opt.value)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition-colors ${
                        isSelected
                          ? "bg-[#191C1F] text-white"
                          : isHighlighted
                            ? "bg-[#F5F6F8] text-[#191C1F]"
                            : "text-[#191C1F]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold">
                          {opt.label}
                        </div>
                        {opt.subtitle && (
                          <div
                            className={`mt-0.5 truncate text-[10.5px] ${
                              isSelected ? "text-white/70" : "text-[#656B72]"
                            }`}
                          >
                            {opt.subtitle}
                          </div>
                        )}
                      </div>
                      {isSelected && (
                        <Check size={14} weight="bold" className="shrink-0" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
