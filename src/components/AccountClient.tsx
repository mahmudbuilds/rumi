"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAuth, useClerk, useUser } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  ArrowsClockwise,
  Camera,
  CheckCircle,
  LockKey,
  PencilSimple,
  Plus,
  Receipt,
  ShieldCheck,
  SignOut,
  Trash,
  UploadSimple,
  UserCircle,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { api } from "../../convex/_generated/api";
import { formatNgn, formatRelativeTime } from "@/lib/format";
import {
  useConvexConfigured,
  useConvexViewerSession,
} from "./ConvexClientProvider";

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;
const MAX_AVATAR_BYTES = 10 * 1024 * 1024;

function MemberPotsList() {
  const { viewerToken, isSessionReady, sessionError, retrySession } =
    useConvexViewerSession();
  const allMine = useQuery(
    api.pots.listForViewer,
    isSessionReady && viewerToken
      ? { viewerToken, includeArchived: true }
      : "skip",
  );
  const [showArchived, setShowArchived] = useState(false);

  if (isSessionReady && !viewerToken) {
    return (
      <div className="rounded-2xl bg-[#FDECEC] p-5 text-center">
        <p className="text-xs font-medium text-[#B42318]">
          {sessionError || "Could not load your live pots right now."}
        </p>
        <button
          type="button"
          onClick={retrySession}
          className="rumi-pill-dark mt-3 px-4 py-2 text-xs"
        >
          <ArrowsClockwise size={13} weight="bold" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  if (!allMine) {
    return (
      <div className="space-y-3">
        {[0, 1].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-2xl bg-[#F5F6F8]" />
        ))}
      </div>
    );
  }

  const activeMine = allMine.filter(({ pot }) => pot.archivedAt === undefined);
  const archivedMine = allMine.filter(({ pot }) => pot.archivedAt !== undefined);
  const visible = showArchived ? allMine : activeMine;

  if (allMine.length === 0) {
    return (
      <div className="rounded-2xl bg-[#F5F6F8] p-6 text-center">
        <p className="text-sm font-medium text-[#191C1F]">
          You haven&apos;t created or joined any pots yet.
        </p>
        <p className="mt-1 text-xs text-[#656B72]">
          Start an electricity, shared MiFi data, or rent pot in 30 seconds.
        </p>
        <Link href="/create" className="rumi-pill-dark mt-4 px-5 py-2.5 text-xs">
          <Plus size={14} weight="bold" />
          <span>Start a Pot</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {archivedMine.length > 0 && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[#656B72]">
            {activeMine.length} active · {archivedMine.length} archived
          </span>
          <button
            type="button"
            onClick={() => setShowArchived((prev) => !prev)}
            className="rounded-full bg-[#F5F6F8] px-3 py-1 text-[11px] font-semibold text-[#191C1F] transition hover:bg-black/10"
          >
            {showArchived
              ? "Hide archived"
              : `Show archived (${archivedMine.length})`}
          </button>
        </div>
      )}

      {visible.length === 0 ? (
        <div className="rounded-2xl bg-[#F5F6F8] p-5 text-center text-xs text-[#656B72]">
          All of your pots are archived. Toggle{" "}
          <button
            type="button"
            onClick={() => setShowArchived(true)}
            className="font-semibold text-[#191C1F] underline underline-offset-2"
          >
            Show archived
          </button>{" "}
          to view receipts and meter tokens.
        </div>
      ) : (
        <div className="space-y-2.5">
          {visible.map(({ pot, paidCount, totalContributors }) => (
            <Link
              key={pot._id}
              href={`/pot/${pot.slug}`}
              className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-black/[0.06] bg-[#F5F6F8] p-3.5 transition-[border-color,background-color,transform] duration-150 active:scale-[0.985] sm:p-4 [@media(hover:hover)]:hover:border-black/20 [@media(hover:hover)]:hover:bg-white"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate font-display text-sm font-bold text-[#191C1F]">
                    {pot.title}
                  </span>
                  {pot.archivedAt !== undefined && (
                    <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#656B72]">
                      Archived
                    </span>
                  )}
                </div>
                <div className="mt-0.5 truncate text-xs text-[#656B72]">
                  {paidCount}/{totalContributors} paid ·{" "}
                  {formatRelativeTime(pot.createdAt)}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                <div className="text-right">
                  <div className="font-display tabular-nums text-sm font-bold text-[#191C1F]">
                    {formatNgn(pot.collectedAmount)}
                  </div>
                  <div className="text-[11px] capitalize text-[#656B72]">
                    {pot.status}
                  </div>
                </div>
                <ArrowRight
                  size={15}
                  weight="bold"
                  className="hidden text-[#656B72] min-[380px]:block"
                />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function AccountClient() {
  const { isSignedIn } = useAuth();
  const { user } = useUser();
  const { signOut } = useClerk();
  const convexConfigured = useConvexConfigured();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const modalOpenRef = useRef(false);
  const capturedUrlRef = useRef<string | null>(null);

  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [capturedPreviewUrl, setCapturedPreviewUrl] = useState<string | null>(null);
  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoSuccess, setPhotoSuccess] = useState<string | null>(null);
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);

  const email = user?.primaryEmailAddress?.emailAddress ?? "";
  const fullName =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    user?.username ||
    "Rumi Member";

  const initials = fullName
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const externalAvatarUrl =
    user?.externalAccounts?.find((account) => Boolean(account.imageUrl))
      ?.imageUrl ?? null;
  const profileImageUrl = user?.hasImage
    ? user.imageUrl
    : externalAvatarUrl || (user?.imageUrl ?? null);
  const showAvatarImage =
    Boolean(profileImageUrl) && failedImageUrl !== profileImageUrl;

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const clearCapturedPreview = useCallback(() => {
    if (capturedUrlRef.current) {
      URL.revokeObjectURL(capturedUrlRef.current);
      capturedUrlRef.current = null;
    }
    setCapturedPreviewUrl(null);
    setCapturedFile(null);
  }, []);

  const closePhotoModal = useCallback(() => {
    modalOpenRef.current = false;
    stopCameraStream();
    clearCapturedPreview();
    setPhotoError(null);
    setPhotoModalOpen(false);
  }, [stopCameraStream, clearCapturedPreview]);

  useEffect(() => {
    modalOpenRef.current = photoModalOpen;
    if (!photoModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !photoBusy) {
        closePhotoModal();
      }
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [photoModalOpen, photoBusy, closePhotoModal]);

  useEffect(() => {
    return () => {
      modalOpenRef.current = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (capturedUrlRef.current) {
        URL.revokeObjectURL(capturedUrlRef.current);
      }
    };
  }, []);

  const startLiveCamera = async (nextFacing: "user" | "environment" = facingMode) => {
    setPhotoError(null);
    clearCapturedPreview();
    stopCameraStream();

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      cameraInputRef.current?.click();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: nextFacing },
          width: { ideal: 720 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      // If modal closed or unmounted while waiting on camera permission, release immediately
      if (!modalOpenRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      setFacingMode(nextFacing);
      setCameraActive(true);
    } catch {
      if (modalOpenRef.current) {
        cameraInputRef.current?.click();
      }
    }
  };

  useEffect(() => {
    if (!cameraActive || !videoRef.current || !streamRef.current) return;
    videoRef.current.srcObject = streamRef.current;
    void videoRef.current.play().catch(() => {});
  }, [cameraActive]);

  const handleCaptureSnapshot = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const size = Math.min(video.videoWidth, video.videoHeight);
    const sx = (video.videoWidth - size) / 2;
    const sy = (video.videoHeight - size) / 2;

    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 640;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (facingMode === "user") {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, sx, sy, size, size, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setPhotoError("Could not capture photo. Try again.");
          return;
        }
        const file = new File([blob], `rumi-avatar-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        stopCameraStream();
        if (capturedUrlRef.current) {
          URL.revokeObjectURL(capturedUrlRef.current);
        }
        const url = URL.createObjectURL(blob);
        capturedUrlRef.current = url;
        setCapturedPreviewUrl(url);
        setCapturedFile(file);
      },
      "image/jpeg",
      0.92,
    );
  };

  const uploadProfileFile = async (file: File) => {
    if (!user) return;
    if (!file.type.startsWith("image/")) {
      setPhotoError("Please select a valid image file (PNG, JPG, or WebP).");
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setPhotoError("Image must be 10 MB or smaller.");
      return;
    }

    setPhotoError(null);
    setPhotoBusy(true);
    try {
      await user.setProfileImage({ file });
      await user.reload();
      setFailedImageUrl(null);
      setPhotoSuccess("Profile photo updated.");
      closePhotoModal();
    } catch (err) {
      setPhotoError(
        err instanceof Error
          ? err.message
          : "Could not update your profile photo. Please try again.",
      );
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await uploadProfileFile(file);
  };

  const handleRemovePhoto = async () => {
    if (!user) return;
    setPhotoError(null);
    setPhotoBusy(true);
    try {
      await user.setProfileImage({ file: null });
      await user.reload();
      setFailedImageUrl(null);
      setPhotoSuccess("Profile photo removed.");
      closePhotoModal();
    } catch (err) {
      setPhotoError(
        err instanceof Error
          ? err.message
          : "Could not remove profile photo.",
      );
    } finally {
      setPhotoBusy(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#F5F6F8] pb-[calc(env(safe-area-inset-bottom)+7rem)] pt-24 sm:pb-24 sm:pt-28">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        {!isSignedIn ? (
          <div className="rumi-surface p-6 text-center sm:p-10">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[20px] bg-[#191C1F] text-white shadow-lg">
              <UserCircle size={30} weight="fill" />
            </div>
            <h1 className="font-display mt-5 text-3xl font-bold tracking-[-0.035em] text-[#191C1F] sm:text-4xl">
              Your rumi account
            </h1>
            <p className="mx-auto mt-2.5 max-w-md text-sm text-[#525860]">
              Every contributor on rumi uses a verified account so payments,
              automatic electricity tokens, and instant refunds stay protected.
            </p>

            <div className="mx-auto mt-6 grid max-w-lg gap-3 text-left sm:grid-cols-3">
              {[
                {
                  icon: ShieldCheck,
                  title: "Verified shares",
                  sub: "Every contribution tied to your account",
                },
                {
                  icon: Receipt,
                  title: "Saved tokens",
                  sub: "Access prepaid meter tokens anytime",
                },
                {
                  icon: LockKey,
                  title: "Instant refunds",
                  sub: "Protected if a flat pot cancels early",
                },
              ].map((perk) => {
                const Icon = perk.icon;
                return (
                  <div
                    key={perk.title}
                    className="rounded-2xl bg-[#F5F6F8] p-3.5"
                  >
                    <Icon size={18} weight="bold" className="text-[#191C1F]" />
                    <div className="font-display mt-2 text-xs font-bold text-[#191C1F]">
                      {perk.title}
                    </div>
                    <div className="mt-0.5 text-[11px] leading-snug text-[#656B72]">
                      {perk.sub}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                href="/sign-up?redirect_url=/account"
                className="rumi-pill-dark w-full px-7 py-3 text-sm sm:w-auto"
              >
                <span>Create free account</span>
                <ArrowRight size={15} weight="bold" />
              </Link>
              <Link
                href="/sign-in?redirect_url=/account"
                className="rumi-pill-outline w-full px-7 py-3 text-sm sm:w-auto"
              >
                <span>Log in</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-5 sm:space-y-6">
            {/* Hidden file pickers for upload and native mobile camera capture */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handleFileSelected}
              className="hidden"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="user"
              onChange={handleFileSelected}
              className="hidden"
            />

            {photoSuccess && (
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#E7F7EE] px-4 py-3 text-xs font-medium text-[#0B7A43]">
                <div className="flex items-center gap-2">
                  <CheckCircle size={16} weight="fill" className="shrink-0" />
                  <span>{photoSuccess}</span>
                </div>
                <button
                  type="button"
                  aria-label="Dismiss notification"
                  onClick={() => setPhotoSuccess(null)}
                  className="rounded-full p-1 text-[#0B7A43]/70 hover:bg-black/5 hover:text-[#0B7A43]"
                >
                  <X size={13} weight="bold" />
                </button>
              </div>
            )}

            {/* Profile Card */}
            <section className="overflow-hidden rounded-[24px] bg-[#191C1F] p-5 text-white shadow-xl sm:rounded-[28px] sm:p-8">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoSuccess(null);
                      setPhotoError(null);
                      setPhotoModalOpen(true);
                    }}
                    aria-label="Edit profile picture"
                    className="group relative h-16 w-16 shrink-0 rounded-full ring-2 ring-white/25 transition-transform duration-150 active:scale-95 sm:h-[72px] sm:w-[72px]"
                  >
                    <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-white/14 font-display text-xl font-bold text-white">
                      {showAvatarImage && profileImageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={profileImageUrl}
                          alt={fullName}
                          onError={() => setFailedImageUrl(profileImageUrl)}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        initials
                      )}
                    </div>
                    <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#191C1F] bg-white text-[#191C1F] shadow-sm transition-transform duration-150 group-hover:scale-105">
                      <Camera size={12} weight="fill" />
                    </span>
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                      <CheckCircle size={12} weight="fill" />
                      <span>Verified Account</span>
                    </div>
                    <h1 className="font-display mt-1.5 truncate text-2xl font-bold tracking-[-0.03em] text-white sm:text-3xl">
                      {fullName}
                    </h1>
                    <p className="truncate text-xs text-white/65">{email}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoSuccess(null);
                      setPhotoError(null);
                      setPhotoModalOpen(true);
                    }}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition-[background-color,transform] duration-150 active:scale-[0.97] sm:flex-none [@media(hover:hover)]:hover:bg-white/18"
                  >
                    <PencilSimple size={14} weight="bold" />
                    <span>Edit photo</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => signOut({ redirectUrl: "/" })}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition-[background-color,transform] duration-150 active:scale-[0.97] sm:flex-none [@media(hover:hover)]:hover:bg-white/18"
                  >
                    <SignOut size={15} weight="bold" />
                    <span>Sign out</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Quick Actions */}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
              <Link
                href="/create"
                className="rumi-surface flex min-w-0 items-center justify-between gap-2 p-3.5 transition-[border-color,transform] duration-150 active:scale-[0.98] sm:gap-3 sm:p-5 [@media(hover:hover)]:hover:border-black/20"
              >
                <div className="min-w-0">
                  <div className="truncate font-display text-sm font-bold text-[#191C1F]">
                    Start a Pot
                  </div>
                  <div className="mt-0.5 truncate text-xs text-[#656B72]">
                    Split a new bill
                  </div>
                </div>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#191C1F] text-white sm:h-9 sm:w-9">
                  <Plus size={16} weight="bold" />
                </span>
              </Link>

              <Link
                href="/pots"
                className="rumi-surface flex min-w-0 items-center justify-between gap-2 p-3.5 transition-[border-color,transform] duration-150 active:scale-[0.98] sm:gap-3 sm:p-5 [@media(hover:hover)]:hover:border-black/20"
              >
                <div className="min-w-0">
                  <div className="truncate font-display text-sm font-bold text-[#191C1F]">
                    Explore Pots
                  </div>
                  <div className="mt-0.5 truncate text-xs text-[#656B72]">
                    Pay your share
                  </div>
                </div>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F5F6F8] text-[#191C1F] sm:h-9 sm:w-9">
                  <ArrowRight size={16} weight="bold" />
                </span>
              </Link>
            </div>

            {/* Organized & Joined Pots */}
            <section className="rumi-surface min-w-0 p-4 sm:p-7">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold text-[#191C1F]">
                    Your pots
                  </h2>
                  <p className="mt-0.5 text-xs text-[#656B72]">
                    Manage shares, tokens, and refunds for pots you organized or joined.
                  </p>
                </div>
                <Link
                  href="/pots"
                  className="shrink-0 text-xs font-semibold text-[#0075EB] hover:underline"
                >
                  View all
                </Link>
              </div>

              {convexConfigured ? (
                <MemberPotsList />
              ) : (
                <div className="rounded-2xl bg-[#F5F6F8] p-6 text-center text-xs text-[#656B72]">
                  Connect Convex to sync your pots in real time.
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {/* Edit / Capture Profile Photo Modal */}
      <AnimatePresence>
        {photoModalOpen && isSignedIn && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Edit profile photo"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-4 backdrop-blur-xs sm:items-center"
            onClick={(e) => {
              if (e.target === e.currentTarget && !photoBusy) {
                closePhotoModal();
              }
            }}
          >
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
              className="w-full max-w-md overflow-hidden rounded-[26px] bg-white p-5 shadow-2xl sm:p-6"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#191C1F]">
                    Profile photo
                  </h2>
                  <p className="text-xs text-[#656B72]">
                    Take a new photo or upload one from your device.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={photoBusy}
                  onClick={closePhotoModal}
                  aria-label="Close photo editor"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F5F6F8] text-[#191C1F] transition hover:bg-black/10 disabled:opacity-40"
                >
                  <X size={16} weight="bold" />
                </button>
              </div>

              {photoError && (
                <div className="mt-4 flex items-start gap-2 rounded-2xl bg-[#FDECEC] px-3.5 py-2.5 text-xs font-medium text-[#B42318]">
                  <WarningCircle size={16} weight="fill" className="mt-0.5 shrink-0" />
                  <span>{photoError}</span>
                </div>
              )}

              {/* Preview / Live Camera Stage */}
              <div className="mt-5 flex flex-col items-center">
                {cameraActive ? (
                  <div className="relative h-56 w-56 overflow-hidden rounded-full bg-[#191C1F] ring-4 ring-black/10">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className={`h-full w-full object-cover ${
                        facingMode === "user" ? "-scale-x-100" : ""
                      }`}
                    />
                  </div>
                ) : capturedPreviewUrl ? (
                  <div className="relative h-48 w-48 overflow-hidden rounded-full bg-[#F5F6F8] ring-4 ring-[#191C1F]/10">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={capturedPreviewUrl}
                      alt="Captured preview"
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="flex h-36 w-36 items-center justify-center overflow-hidden rounded-full bg-[#191C1F] font-display text-4xl font-bold text-white ring-4 ring-black/8">
                    {showAvatarImage && profileImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={profileImageUrl}
                        alt={fullName}
                        onError={() => setFailedImageUrl(profileImageUrl)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      initials
                    )}
                  </div>
                )}
              </div>

              {/* Action Controls */}
              <div className="mt-6 space-y-2.5">
                {cameraActive ? (
                  <>
                    <button
                      type="button"
                      onClick={handleCaptureSnapshot}
                      className="rumi-pill-dark w-full px-5 py-3 text-sm"
                    >
                      <Camera size={17} weight="fill" />
                      <span>Capture photo</span>
                    </button>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          void startLiveCamera(
                            facingMode === "user" ? "environment" : "user",
                          )
                        }
                        className="rumi-pill-outline px-4 py-2.5 text-xs"
                      >
                        <ArrowsClockwise size={14} weight="bold" />
                        <span>Flip camera</span>
                      </button>
                      <button
                        type="button"
                        onClick={stopCameraStream}
                        className="rumi-pill-outline px-4 py-2.5 text-xs"
                      >
                        <span>Cancel</span>
                      </button>
                    </div>
                  </>
                ) : capturedFile ? (
                  <>
                    <button
                      type="button"
                      disabled={photoBusy}
                      onClick={() => void uploadProfileFile(capturedFile)}
                      className="rumi-pill-dark w-full px-5 py-3 text-sm"
                    >
                      <CheckCircle size={17} weight="fill" />
                      <span>{photoBusy ? "Saving photo..." : "Use this photo"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={photoBusy}
                      onClick={() => void startLiveCamera(facingMode)}
                      className="rumi-pill-outline w-full px-5 py-2.5 text-xs"
                    >
                      <Camera size={14} weight="bold" />
                      <span>Retake photo</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={photoBusy}
                      onClick={() => void startLiveCamera("user")}
                      className="rumi-pill-dark w-full px-5 py-3 text-sm"
                    >
                      <Camera size={17} weight="fill" />
                      <span>{photoBusy ? "Uploading..." : "Take a photo"}</span>
                    </button>

                    <button
                      type="button"
                      disabled={photoBusy}
                      onClick={() => fileInputRef.current?.click()}
                      className="rumi-pill-outline w-full px-5 py-3 text-sm"
                    >
                      <UploadSimple size={17} weight="bold" />
                      <span>Choose from device</span>
                    </button>

                    {user?.hasImage && (
                      <button
                        type="button"
                        disabled={photoBusy}
                        onClick={() => void handleRemovePhoto()}
                        className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-[#B42318] transition hover:bg-[#FDECEC] disabled:opacity-40"
                      >
                        <Trash size={14} weight="bold" />
                        <span>Remove current photo</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
