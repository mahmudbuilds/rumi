"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth, useUser } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  CheckCircle,
  HouseLine,
  Key,
  LockKey,
  MapPin,
  Plus,
  Trash,
  UsersThree,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { api } from "../../convex/_generated/api";
import { formatNgn } from "@/lib/format";
import { useConvexConfigured } from "./ConvexClientProvider";

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

interface DraftMember {
  id: string;
  name: string;
  email: string;
}

function HouseholdsLiveContent({
  userId,
  email,
}: {
  userId: string;
  email: string;
}) {
  const router = useRouter();
  const households = useQuery(api.households.listForUser, {
    userId,
    email: email || undefined,
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [area, setArea] = useState("");
  const [members, setMembers] = useState<DraftMember[]>([
    { id: "m-1", name: "", email: "" },
    { id: "m-2", name: "", email: "" },
  ]);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [inviteCode, setInviteCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinSuccess, setJoinSuccess] = useState<string | null>(null);

  const addDraftMember = () => {
    setMembers((prev) =>
      prev.length >= 24
        ? prev
        : [...prev, { id: `m-${Date.now()}-${prev.length}`, name: "", email: "" }],
    );
  };

  const removeDraftMember = (id: string) => {
    setMembers((prev) => prev.filter((m) => m.id !== id));
  };

  const updateDraftMember = (
    id: string,
    field: "name" | "email",
    value: string,
  ) => {
    setMembers((prev) =>
      prev.map((m) => (m.id === id ? { ...m, [field]: value } : m)),
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const res = await fetch("/api/households", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          area: area || undefined,
          initialMembers: members
            .filter((m) => m.name.trim())
            .map((m) => ({
              name: m.name.trim(),
              email: m.email.trim() || undefined,
            })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setCreateError(json.error || "Could not create household.");
      } else {
        router.push(`/households/${json.slug}?created=1`);
      }
    } catch {
      setCreateError("Network error while creating household.");
    } finally {
      setCreating(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    setJoinSuccess(null);
    setJoining(true);
    try {
      const res = await fetch("/api/households/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteCode }),
      });
      const json = await res.json();
      if (!res.ok) {
        setJoinError(json.error || "Could not join household.");
      } else {
        setJoinSuccess(
          json.alreadyMember
            ? `You're already a member of ${json.name}.`
            : `Joined ${json.name}! Redirecting...`,
        );
        router.push(`/households/${json.slug}`);
      }
    } catch {
      setJoinError("Network error while joining household.");
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
        <div className="max-w-xl">
          <h1 className="font-display text-[32px] font-bold leading-[1.06] tracking-[-0.035em] text-[#191C1F] sm:text-5xl">
            Households
          </h1>
          <p className="mt-2.5 text-sm text-[#525860] sm:text-base">
            Save your flatmates once, track every shared bill in one household
            dashboard, and pre-fill splits in one tap.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setCreateError(null);
            setCreateOpen((prev) => !prev);
          }}
          className="rumi-pill-dark w-full px-6 py-3 text-sm sm:w-auto"
        >
          <Plus size={15} weight="bold" />
          <span>{createOpen ? "Close form" : "New Household"}</span>
        </button>
      </div>

      {/* Create Household Collapsible Card */}
      <AnimatePresence initial={false}>
        {createOpen && (
          <motion.section
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
            className="rumi-surface p-5 sm:p-8"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#191C1F]">
                  Create a household
                </h2>
                <p className="mt-0.5 text-xs text-[#656B72]">
                  You&apos;ll be set as the household admin and get an invite
                  code &amp; link to share with roommates.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close form"
                onClick={() => setCreateOpen(false)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F5F6F8] text-[#191C1F] hover:bg-black/10"
              >
                <X size={15} weight="bold" />
              </button>
            </div>

            {createError && (
              <div className="mt-4 flex items-start gap-2 rounded-2xl bg-[#FDECEC] px-4 py-3 text-xs font-medium text-[#B42318]">
                <WarningCircle size={16} weight="fill" className="mt-0.5 shrink-0" />
                <span>{createError}</span>
              </div>
            )}

            <form onSubmit={handleCreate} className="mt-5 space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="hh-name"
                    className="block text-xs font-semibold text-[#191C1F]"
                  >
                    Household or flat name
                  </label>
                  <input
                    id="hh-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Flat 4B, Prestige Lodge"
                    className="rumi-input"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="hh-area"
                    className="block text-xs font-semibold text-[#191C1F]"
                  >
                    Area / Hostel (optional)
                  </label>
                  <input
                    id="hh-area"
                    type="text"
                    value={area}
                    onChange={(e) => setArea(e.target.value)}
                    placeholder="e.g. Mayfair, Damico, Yaba, Lekki"
                    className="rumi-input"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[#191C1F]">
                      Add roommates now (optional)
                    </div>
                    <p className="text-[11px] text-[#656B72]">
                      Roommates can also join anytime using your household
                      invite link or code.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addDraftMember}
                    className="rumi-pill-outline min-h-[34px] px-3 py-1 text-xs"
                  >
                    <Plus size={13} weight="bold" />
                    <span>Add row</span>
                  </button>
                </div>

                <div className="mt-3 space-y-2.5">
                  {members.map((m, idx) => (
                    <div
                      key={m.id}
                      className="grid items-center gap-2 rounded-2xl bg-[#F5F6F8] p-3 sm:grid-cols-12"
                    >
                      <input
                        type="text"
                        value={m.name}
                        onChange={(e) =>
                          updateDraftMember(m.id, "name", e.target.value)
                        }
                        placeholder={`Roommate ${idx + 1} name`}
                        className="min-h-[42px] rounded-xl border border-black/10 bg-white px-3 py-2 text-sm text-[#191C1F] outline-none focus:border-[#191C1F] sm:col-span-5 sm:min-h-0 sm:text-xs"
                      />
                      <input
                        type="email"
                        value={m.email}
                        onChange={(e) =>
                          updateDraftMember(m.id, "email", e.target.value)
                        }
                        placeholder="Email (optional — links their account)"
                        className="min-h-[42px] rounded-xl border border-black/10 bg-white px-3 py-2 text-sm text-[#191C1F] outline-none focus:border-[#191C1F] sm:col-span-6 sm:min-h-0 sm:text-xs"
                      />
                      <div className="flex justify-end sm:col-span-1">
                        <button
                          type="button"
                          onClick={() => removeDraftMember(m.id)}
                          aria-label="Remove roommate row"
                          className="flex h-8 w-8 items-center justify-center rounded-full text-[#656B72] hover:bg-[#FDECEC] hover:text-[#B42318]"
                        >
                          <Trash size={14} weight="bold" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rumi-pill-outline px-5 py-2.5 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rumi-pill-dark px-6 py-2.5 text-sm"
                >
                  <span>{creating ? "Creating..." : "Create Household"}</span>
                  <ArrowRight size={15} weight="bold" />
                </button>
              </div>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Join by Invite Code Strip */}
      <section className="rumi-surface p-4 sm:p-5">
        <form
          onSubmit={handleJoin}
          className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#F5F6F8] text-[#191C1F]">
              <Key size={18} weight="bold" />
            </span>
            <div>
              <div className="font-display text-sm font-bold text-[#191C1F]">
                Have a household invite code?
              </div>
              <div className="text-xs text-[#656B72]">
                Enter the 6-character code from your flatmate to join their
                household.
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:w-auto">
            <input
              type="text"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              maxLength={10}
              placeholder="e.g. RM4K9P"
              className="rumi-input min-h-[42px] w-36 py-2 text-center font-mono text-sm font-bold uppercase tracking-widest sm:w-40"
            />
            <button
              type="submit"
              disabled={joining || inviteCode.trim().length < 4}
              className="rumi-pill-dark min-h-[42px] px-5 py-2 text-xs"
            >
              {joining ? "Joining..." : "Join"}
            </button>
          </div>
        </form>

        {joinError && (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#FDECEC] px-3.5 py-2.5 text-xs font-medium text-[#B42318]">
            <WarningCircle size={15} weight="fill" className="shrink-0" />
            <span>{joinError}</span>
          </div>
        )}

        {joinSuccess && (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#E7F7EE] px-3.5 py-2.5 text-xs font-medium text-[#0B7A43]">
            <CheckCircle size={15} weight="fill" className="shrink-0" />
            <span>{joinSuccess}</span>
          </div>
        )}
      </section>

      {/* Households Grid */}
      {!households ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1].map((i) => (
            <div
              key={i}
              className="h-52 animate-pulse rounded-[20px] bg-white sm:rounded-[24px]"
            />
          ))}
        </div>
      ) : households.length === 0 ? (
        <div className="rumi-surface px-6 py-14 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F5F6F8] text-[#191C1F]">
            <HouseLine size={26} weight="bold" />
          </div>
          <h2 className="font-display mt-4 text-xl font-bold text-[#191C1F]">
            No households yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#525860]">
            Create a household for your flat or hostel room to keep all
            electricity, Wi-Fi, and house bills organized with the same
            roommates.
          </p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="rumi-pill-dark mt-6 px-6 py-3 text-sm"
          >
            <Plus size={15} weight="bold" />
            <span>Create your first household</span>
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {households.map((item) => (
            <div
              key={item.household._id}
              className="rumi-surface flex min-w-0 flex-col justify-between p-5 sm:p-6"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F6F8] px-3 py-1 text-[11px] font-semibold text-[#191C1F]">
                    <UsersThree size={13} weight="bold" />
                    <span>
                      {item.memberCount}{" "}
                      {item.memberCount === 1 ? "member" : "members"}
                    </span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    {item.role === "admin" && (
                      <span className="rounded-full bg-[#191C1F] px-2.5 py-0.5 text-[10.5px] font-semibold text-white">
                        Admin
                      </span>
                    )}
                    <span className="rounded-full bg-[#E8F3FF] px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#0075EB]">
                      {item.household.inviteCode}
                    </span>
                  </div>
                </div>

                <Link
                  href={`/households/${item.household.slug}`}
                  className="font-display mt-3.5 block break-words text-xl font-bold tracking-[-0.02em] text-[#191C1F] hover:underline"
                >
                  {item.household.name}
                </Link>

                {item.household.area && (
                  <div className="mt-1 inline-flex items-center gap-1 text-xs text-[#656B72]">
                    <MapPin size={12} weight="bold" />
                    <span>{item.household.area}</span>
                  </div>
                )}

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-[#F5F6F8] p-3">
                  <div className="min-w-0">
                    <div className="text-[10.5px] text-[#656B72]">Pooled</div>
                    <div className="truncate font-display tabular-nums text-sm font-bold text-[#191C1F]">
                      {formatNgn(item.totalPooled)}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10.5px] text-[#656B72]">
                      Outstanding
                    </div>
                    <div className="truncate font-display tabular-nums text-sm font-bold text-[#9A5B00]">
                      {formatNgn(item.totalOutstanding)}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10.5px] text-[#656B72]">Bills</div>
                    <div className="truncate font-display tabular-nums text-sm font-bold text-[#0B7A43]">
                      {item.fulfilledPotCount}/{item.potCount} done
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex items-center gap-2">
                <Link
                  href={`/households/${item.household.slug}`}
                  className="rumi-pill-dark min-h-[40px] flex-1 px-4 py-2 text-xs"
                >
                  <span>Open Dashboard</span>
                  <ArrowRight size={13} weight="bold" />
                </Link>
                <Link
                  href={`/create?household=${encodeURIComponent(item.household.slug)}`}
                  className="rumi-pill-outline min-h-[40px] px-3.5 py-2 text-xs"
                >
                  <Plus size={13} weight="bold" />
                  <span>New Bill</span>
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function HouseholdsClient() {
  const { isSignedIn, userId } = useAuth();
  const { user } = useUser();
  const convexConfigured = useConvexConfigured();
  const email =
    user?.primaryEmailAddress?.emailAddress?.trim().toLowerCase() ?? "";

  return (
    <div className="min-h-[100dvh] bg-[#F5F6F8] pb-[calc(env(safe-area-inset-bottom)+7rem)] pt-24 sm:pb-24 sm:pt-28">
      <div className="mx-auto max-w-[1120px] px-4 sm:px-8">
        {!isSignedIn ? (
          <div className="rumi-surface mx-auto max-w-xl p-6 text-center sm:p-10">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[20px] bg-[#191C1F] text-white shadow-lg">
              <LockKey size={26} weight="fill" />
            </div>
            <h1 className="font-display mt-5 text-3xl font-bold tracking-[-0.035em] text-[#191C1F]">
              Sign in to manage households
            </h1>
            <p className="mx-auto mt-2.5 max-w-md text-sm text-[#525860]">
              Create a shared household for your flatmates, invite members with
              one code, and track every utility and rent bill together.
            </p>
            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                href="/sign-in?redirect_url=/households"
                className="rumi-pill-dark w-full px-7 py-3 text-sm sm:w-auto"
              >
                <span>Log in</span>
                <ArrowRight size={15} weight="bold" />
              </Link>
              <Link
                href="/sign-up?redirect_url=/households"
                className="rumi-pill-outline w-full px-7 py-3 text-sm sm:w-auto"
              >
                <span>Create free account</span>
              </Link>
            </div>
          </div>
        ) : convexConfigured ? (
          <HouseholdsLiveContent userId={userId ?? ""} email={email} />
        ) : (
          <div className="rumi-surface p-8 text-center">
            <h1 className="font-display text-2xl font-bold text-[#191C1F]">
              Households unavailable
            </h1>
            <p className="mt-2 text-sm text-[#656B72]">
              Connect Convex to create and sync shared households.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
