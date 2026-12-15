"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth, useSignUp } from "@clerk/nextjs";
import { AnimatePresence, motion } from "motion/react";
import {
  AppleLogo,
  ArrowRight,
  EnvelopeSimple,
  Eye,
  EyeSlash,
  GoogleLogo,
  ShieldCheck,
  WarningCircle,
} from "@phosphor-icons/react";
import { AuthShell } from "./AuthShell";

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

function getSafeRedirectUrl(raw: string | null): string {
  if (!raw) return "/dashboard";
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    /[\r\n]/.test(trimmed)
  ) {
    return "/dashboard";
  }
  return trimmed;
}

export function CustomSignUp() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTarget = getSafeRedirectUrl(searchParams.get("redirect_url"));
  const { isSignedIn } = useAuth();
  const { signUp, errors, fetchStatus } = useSignUp();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [resendInfo, setResendInfo] = useState<string | null>(null);

  const isBusy = fetchStatus === "fetching";

  const finalizeSession = async () => {
    await signUp.finalize({
      navigate: ({ session, decorateUrl }) => {
        if (session?.currentTask) {
          router.push(redirectTarget);
          return;
        }
        const url = decorateUrl(redirectTarget);
        if (url.startsWith("http")) {
          window.location.href = url;
        } else {
          router.push(url);
        }
      },
    });
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setResendInfo(null);

    const { error } = await signUp.password({
      emailAddress: email.trim(),
      password,
      firstName: firstName.trim() || undefined,
      lastName: lastName.trim() || undefined,
    });

    if (error) {
      setLocalError(error.longMessage || error.message || "Could not create account.");
      return;
    }

    if (signUp.status === "complete") {
      await finalizeSession();
      return;
    }

    const verifyReq = await signUp.verifications.sendEmailCode();
    if (verifyReq.error) {
      setLocalError(
        verifyReq.error.longMessage ||
          verifyReq.error.message ||
          "Could not send verification email.",
      );
      return;
    }

    setVerifying(true);
  };

  const handleVerifyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    const { error } = await signUp.verifications.verifyEmailCode({
      code: code.trim(),
    });

    if (error) {
      setLocalError(error.longMessage || error.message || "Invalid verification code.");
      return;
    }

    if (signUp.status === "complete") {
      await finalizeSession();
      return;
    }

    setLocalError("Additional verification is required to finish creating your account.");
  };

  const handleResend = async () => {
    setLocalError(null);
    const { error } = await signUp.verifications.sendEmailCode();
    if (error) {
      setLocalError(error.longMessage || error.message || "Could not resend code.");
      return;
    }
    setResendInfo(`Fresh verification code sent to ${email.trim()}.`);
  };

  const handleSSO = async (strategy: "oauth_google" | "oauth_apple") => {
    setLocalError(null);
    const label = strategy === "oauth_apple" ? "Apple" : "Google";
    const { error } = await signUp.sso({
      strategy,
      redirectUrl: redirectTarget,
      redirectCallbackUrl: "/sso-callback",
    });
    if (error) {
      setLocalError(error.longMessage || error.message || `${label} sign-up unavailable.`);
    }
  };

  if (isSignedIn) {
    return (
      <AuthShell mode="sign-up">
        <div className="space-y-4">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E7F7EE] text-[#0B7A43]">
            <ShieldCheck size={24} weight="fill" />
          </div>
          <h1 className="font-display text-3xl font-bold tracking-[-0.03em] text-[#191C1F]">
            You&apos;re signed in
          </h1>
          <p className="text-sm text-[#656B72]">
            Your rumi account is active and ready to split bills.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link href="/dashboard" className="rumi-pill-dark px-6 py-3 text-sm">
              <span>Open Dashboard</span>
              <ArrowRight size={15} weight="bold" />
            </Link>
            <Link href="/create" className="rumi-pill-outline px-6 py-3 text-sm">
              <span>Start a Pot</span>
            </Link>
          </div>
        </div>
      </AuthShell>
    );
  }

  const globalError =
    localError ||
    errors?.global?.[0]?.longMessage ||
    errors?.global?.[0]?.message ||
    null;

  const showVerifyScreen =
    verifying ||
    (signUp.status === "missing_requirements" &&
      signUp.unverifiedFields.includes("email_address") &&
      signUp.missingFields.length === 0);

  return (
    <AuthShell mode="sign-up">
      <AnimatePresence mode="wait">
        {showVerifyScreen ? (
          <motion.div
            key="signup-verify"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
          >
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F5F6F8] text-[#191C1F]">
              <EnvelopeSimple size={24} weight="bold" />
            </div>
            <h1 className="font-display mt-4 text-3xl font-bold tracking-[-0.03em] text-[#191C1F]">
              Verify your email
            </h1>
            <p className="mt-2 text-sm text-[#656B72]">
              We sent a 6-digit code to{" "}
              <span className="font-semibold text-[#191C1F]">{email}</span>. Enter it below
              to activate your rumi account.
            </p>

            {globalError && (
              <div className="mt-5 flex items-start gap-2.5 rounded-2xl bg-[#FDECEC] px-4 py-3 text-xs font-medium text-[#B42318]">
                <WarningCircle size={16} weight="fill" className="mt-0.5 shrink-0" />
                <span>{globalError}</span>
              </div>
            )}

            {resendInfo && (
              <div className="mt-5 rounded-2xl bg-[#E7F7EE] px-4 py-3 text-xs font-medium text-[#0B7A43]">
                {resendInfo}
              </div>
            )}

            <form onSubmit={handleVerifyEmail} className="mt-6 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="signup-otp"
                  className="block text-xs font-semibold text-[#191C1F]"
                >
                  Verification code
                </label>
                <input
                  id="signup-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="123456"
                  className="rumi-input font-mono text-center text-lg tracking-[0.3em]"
                />
                {errors?.fields?.code && (
                  <p className="text-xs text-[#B42318]">{errors.fields.code.message}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={isBusy}
                className="rumi-pill-dark w-full px-6 py-3.5 text-sm"
              >
                <span>{isBusy ? "Activating account..." : "Verify & enter rumi"}</span>
                <ArrowRight size={16} weight="bold" />
              </button>
            </form>

            <div className="mt-4 flex items-center justify-between text-xs">
              <button
                type="button"
                disabled={isBusy}
                onClick={handleResend}
                className="min-h-[40px] font-semibold text-[#0075EB] hover:underline"
              >
                Resend code
              </button>
              <button
                type="button"
                onClick={() => {
                  signUp.reset();
                  setVerifying(false);
                  setCode("");
                  setLocalError(null);
                }}
                className="min-h-[40px] font-medium text-[#656B72] hover:text-[#191C1F]"
              >
                Use another email
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="signup-form"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
          >
            <h1 className="font-display text-3xl font-bold tracking-[-0.035em] text-[#191C1F] sm:text-4xl">
              Create your account
            </h1>
            <p className="mt-2 text-sm text-[#656B72]">
              Start pooling prepaid electricity, shared MiFi data, and flat rent in under a minute.
            </p>

            <div className="mt-6 space-y-2.5 sm:mt-7">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleSSO("oauth_google")}
                className="rumi-pill-outline w-full px-5 py-3 text-sm"
              >
                <GoogleLogo size={18} weight="bold" />
                <span>Sign up with Google</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleSSO("oauth_apple")}
                className="rumi-pill-dark w-full px-5 py-3 text-sm"
              >
                <AppleLogo size={18} weight="fill" />
                <span>Sign up with Apple</span>
              </button>
            </div>

            <div className="my-5 flex items-center gap-3 sm:my-6">
              <div className="h-px flex-1 bg-black/10" />
              <span className="text-xs font-medium text-[#656B72]">or with email</span>
              <div className="h-px flex-1 bg-black/10" />
            </div>

            {globalError && (
              <div className="mb-5 flex items-start gap-2.5 rounded-2xl bg-[#FDECEC] px-4 py-3 text-xs font-medium text-[#B42318]">
                <WarningCircle size={16} weight="fill" className="mt-0.5 shrink-0" />
                <span>{globalError}</span>
              </div>
            )}

            <form onSubmit={handleCreateAccount} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="signup-first"
                    className="block text-xs font-semibold text-[#191C1F]"
                  >
                    First name
                  </label>
                  <input
                    id="signup-first"
                    type="text"
                    autoComplete="given-name"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Chidinma"
                    className="rumi-input"
                  />
                  {errors?.fields?.firstName && (
                    <p className="text-xs text-[#B42318]">
                      {errors.fields.firstName.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="signup-last"
                    className="block text-xs font-semibold text-[#191C1F]"
                  >
                    Last name
                  </label>
                  <input
                    id="signup-last"
                    type="text"
                    autoComplete="family-name"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Okafor"
                    className="rumi-input"
                  />
                  {errors?.fields?.lastName && (
                    <p className="text-xs text-[#B42318]">
                      {errors.fields.lastName.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="signup-email"
                  className="block text-xs font-semibold text-[#191C1F]"
                >
                  Email address
                </label>
                <input
                  id="signup-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="rumi-input"
                />
                {errors?.fields?.emailAddress && (
                  <p className="text-xs text-[#B42318]">
                    {errors.fields.emailAddress.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="signup-password"
                  className="block text-xs font-semibold text-[#191C1F]"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="signup-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="rumi-input pr-12"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-[#656B72] transition-colors hover:text-[#191C1F]"
                  >
                    {showPassword ? <EyeSlash size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {errors?.fields?.password && (
                  <p className="text-xs text-[#B42318]">
                    {errors.fields.password.message}
                  </p>
                )}
              </div>

              {/* Required mount target for Clerk bot protection */}
              <div id="clerk-captcha" />

              <button
                type="submit"
                disabled={isBusy}
                className="rumi-pill-dark mt-2 w-full px-6 py-3.5 text-sm"
              >
                <span>{isBusy ? "Creating account..." : "Create account"}</span>
                <ArrowRight size={16} weight="bold" />
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-[#656B72] sm:mt-7">
              Already have an account?{" "}
              <Link
                href={
                  redirectTarget !== "/dashboard"
                    ? `/sign-in?redirect_url=${encodeURIComponent(redirectTarget)}`
                    : "/sign-in"
                }
                className="font-semibold text-[#191C1F] underline-offset-4 hover:underline"
              >
                Log in
              </Link>
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </AuthShell>
  );
}
