"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth, useSignIn } from "@clerk/nextjs";
import { AnimatePresence, motion } from "motion/react";
import {
  AppleLogo,
  ArrowRight,
  EnvelopeSimple,
  Eye,
  EyeSlash,
  GoogleLogo,
  Key,
  ShieldCheck,
  WarningCircle,
} from "@phosphor-icons/react";
import { AuthShell } from "./AuthShell";

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

type SignInView = "credentials" | "email-code" | "mfa" | "forgot-request" | "forgot-reset";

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

export function CustomSignIn() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTarget = getSafeRedirectUrl(searchParams.get("redirect_url"));
  const { isSignedIn } = useAuth();
  const { signIn, errors, fetchStatus } = useSignIn();

  const [view, setView] = useState<SignInView>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetCodeVerified, setResetCodeVerified] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const isBusy = fetchStatus === "fetching";

  const finalizeSession = async () => {
    await signIn.finalize({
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

  const handlePasswordSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setInfoMessage(null);

    const { error } = await signIn.password({
      emailAddress: email.trim(),
      password,
    });

    if (error) {
      setLocalError(error.longMessage || error.message || "Could not sign in.");
      return;
    }

    if (signIn.status === "complete") {
      await finalizeSession();
      return;
    }

    if (
      signIn.status === "needs_second_factor" ||
      signIn.status === "needs_client_trust"
    ) {
      const mfaRes = await signIn.mfa.sendEmailCode();
      if (mfaRes.error) {
        setLocalError(
          mfaRes.error.longMessage ||
            mfaRes.error.message ||
            "Email verification is not available for this account's MFA method.",
        );
        return;
      }
      setInfoMessage(`We sent a 6-digit verification code to ${email.trim()}.`);
      setView("mfa");
      return;
    }

    setLocalError("Additional verification is required to complete sign-in.");
  };

  const handleSendEmailCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setInfoMessage(null);

    if (!email.trim()) {
      setLocalError("Enter your email address first.");
      return;
    }

    const { error } = await signIn.emailCode.sendCode({
      emailAddress: email.trim(),
    });

    if (error) {
      setLocalError(error.longMessage || error.message || "Could not send code.");
      return;
    }

    setInfoMessage(`Enter the 6-digit login code sent to ${email.trim()}.`);
    setView("email-code");
  };

  const handleVerifyEmailCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    const { error } = await signIn.emailCode.verifyCode({ code: code.trim() });
    if (error) {
      setLocalError(error.longMessage || error.message || "Invalid code.");
      return;
    }

    if (signIn.status === "complete") {
      await finalizeSession();
      return;
    }

    if (
      signIn.status === "needs_second_factor" ||
      signIn.status === "needs_client_trust"
    ) {
      const mfaRes = await signIn.mfa.sendEmailCode();
      if (mfaRes.error) {
        setLocalError(
          mfaRes.error.longMessage ||
            mfaRes.error.message ||
            "Additional verification is required to complete sign-in.",
        );
        return;
      }
      setCode("");
      setInfoMessage(`We sent a 6-digit verification code to ${email.trim()}.`);
      setView("mfa");
      return;
    }

    setLocalError("Additional verification is required to complete sign-in.");
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    const { error } = await signIn.mfa.verifyEmailCode({ code: code.trim() });
    if (error) {
      setLocalError(error.longMessage || error.message || "Verification failed.");
      return;
    }

    if (signIn.status === "complete") {
      await finalizeSession();
      return;
    }

    setLocalError("Sign-in could not be completed. Please try again.");
  };

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setInfoMessage(null);
    setResetCodeVerified(false);

    const createRes = await signIn.create({ identifier: email.trim() });
    if (createRes.error) {
      setLocalError(
        createRes.error.longMessage || createRes.error.message || "Account not found.",
      );
      return;
    }

    const { error } = await signIn.resetPasswordEmailCode.sendCode();
    if (error) {
      setLocalError(error.longMessage || error.message || "Could not send reset code.");
      return;
    }

    setCode("");
    setInfoMessage(`Reset code sent to ${email.trim()}.`);
    setView("forgot-reset");
  };

  const handleForgotReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (!resetCodeVerified) {
      const verifyRes = await signIn.resetPasswordEmailCode.verifyCode({
        code: code.trim(),
      });
      if (verifyRes.error) {
        setLocalError(
          verifyRes.error.longMessage ||
            verifyRes.error.message ||
            "Invalid reset code.",
        );
        return;
      }
      setResetCodeVerified(true);
    }

    const submitRes = await signIn.resetPasswordEmailCode.submitPassword({
      password: newPassword,
    });
    if (submitRes.error) {
      setLocalError(
        submitRes.error.longMessage ||
          submitRes.error.message ||
          "Could not update password.",
      );
      return;
    }

    if (signIn.status === "complete") {
      setResetCodeVerified(false);
      await finalizeSession();
      return;
    }

    setLocalError(
      "Password updated, but additional verification is required to sign in.",
    );
  };

  const handleSSO = async (strategy: "oauth_google" | "oauth_apple") => {
    setLocalError(null);
    const label = strategy === "oauth_apple" ? "Apple" : "Google";
    const { error } = await signIn.sso({
      strategy,
      redirectUrl: redirectTarget,
      redirectCallbackUrl: "/sso-callback",
    });
    if (error) {
      setLocalError(error.longMessage || error.message || `${label} sign-in unavailable.`);
    }
  };

  if (isSignedIn) {
    return (
      <AuthShell mode="sign-in">
        <div className="space-y-4">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E7F7EE] text-[#0B7A43]">
            <ShieldCheck size={24} weight="fill" />
          </div>
          <h1 className="font-display text-3xl font-bold tracking-[-0.03em] text-[#191C1F]">
            You&apos;re already signed in
          </h1>
          <p className="text-sm text-[#656B72]">
            Head straight to your roommate pots or start a new shared bill.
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

  return (
    <AuthShell mode="sign-in">
      <AnimatePresence mode="wait">
        {view === "credentials" && (
          <motion.div
            key="signin-credentials"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
          >
            <h1 className="font-display text-3xl font-bold tracking-[-0.035em] text-[#191C1F] sm:text-4xl">
              Welcome back
            </h1>
            <p className="mt-2 text-sm text-[#656B72]">
              Sign in to create roommate pots, track shares, and view verified tokens.
            </p>

            <div className="mt-6 space-y-2.5 sm:mt-7">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleSSO("oauth_google")}
                className="rumi-pill-outline w-full px-5 py-3 text-sm"
              >
                <GoogleLogo size={18} weight="bold" />
                <span>Continue with Google</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleSSO("oauth_apple")}
                className="rumi-pill-dark w-full px-5 py-3 text-sm"
              >
                <AppleLogo size={18} weight="fill" />
                <span>Continue with Apple</span>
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

            <form onSubmit={handlePasswordSignIn} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="signin-email"
                  className="block text-xs font-semibold text-[#191C1F]"
                >
                  Email address
                </label>
                <input
                  id="signin-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="rumi-input"
                />
                {errors?.fields?.identifier && (
                  <p className="text-xs text-[#B42318]">
                    {errors.fields.identifier.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="signin-password"
                    className="block text-xs font-semibold text-[#191C1F]"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setLocalError(null);
                      setView("forgot-request");
                    }}
                    className="py-1 text-xs font-medium text-[#0075EB] hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="signin-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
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

              <button
                type="submit"
                disabled={isBusy}
                className="rumi-pill-dark mt-2 w-full px-6 py-3.5 text-sm"
              >
                <span>{isBusy ? "Signing in..." : "Sign in"}</span>
                <ArrowRight size={16} weight="bold" />
              </button>
            </form>

            <button
              type="button"
              disabled={isBusy}
              onClick={handleSendEmailCode}
              className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold text-[#656B72] transition-[background-color,color] duration-150 [@media(hover:hover)]:hover:bg-[#F5F6F8] [@media(hover:hover)]:hover:text-[#191C1F]"
            >
              <EnvelopeSimple size={15} weight="bold" />
              <span>Sign in with a one-time email code instead</span>
            </button>

            <p className="mt-6 text-center text-sm text-[#656B72] sm:mt-7">
              New to rumi?{" "}
              <Link
                href={
                  redirectTarget !== "/dashboard"
                    ? `/sign-up?redirect_url=${encodeURIComponent(redirectTarget)}`
                    : "/sign-up"
                }
                className="font-semibold text-[#191C1F] underline-offset-4 hover:underline"
              >
                Create an account
              </Link>
            </p>
          </motion.div>
        )}

        {(view === "email-code" || view === "mfa") && (
          <motion.div
            key="signin-otp"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
          >
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F5F6F8] text-[#191C1F]">
              <ShieldCheck size={24} weight="bold" />
            </div>
            <h1 className="font-display mt-4 text-3xl font-bold tracking-[-0.03em] text-[#191C1F]">
              Check your inbox
            </h1>
            <p className="mt-2 text-sm text-[#656B72]">
              {infoMessage || "Enter the 6-digit verification code sent to your email."}
            </p>

            {globalError && (
              <div className="mt-5 flex items-start gap-2.5 rounded-2xl bg-[#FDECEC] px-4 py-3 text-xs font-medium text-[#B42318]">
                <WarningCircle size={16} weight="fill" className="mt-0.5 shrink-0" />
                <span>{globalError}</span>
              </div>
            )}

            <form
              onSubmit={view === "email-code" ? handleVerifyEmailCode : handleVerifyMfa}
              className="mt-6 space-y-4"
            >
              <div className="space-y-1.5">
                <label
                  htmlFor="signin-otp"
                  className="block text-xs font-semibold text-[#191C1F]"
                >
                  6-digit verification code
                </label>
                <input
                  id="signin-otp"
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
                <span>{isBusy ? "Verifying..." : "Verify & continue"}</span>
                <ArrowRight size={16} weight="bold" />
              </button>
            </form>

            <button
              type="button"
              onClick={() => {
                signIn.reset();
                setCode("");
                setLocalError(null);
                setView("credentials");
              }}
              className="mt-4 min-h-[44px] w-full text-center text-xs font-semibold text-[#656B72] hover:text-[#191C1F]"
            >
              Back to sign in
            </button>
          </motion.div>
        )}

        {view === "forgot-request" && (
          <motion.div
            key="signin-forgot-request"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
          >
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F5F6F8] text-[#191C1F]">
              <Key size={22} weight="bold" />
            </div>
            <h1 className="font-display mt-4 text-3xl font-bold tracking-[-0.03em] text-[#191C1F]">
              Reset your password
            </h1>
            <p className="mt-2 text-sm text-[#656B72]">
              We&apos;ll send a 6-digit reset code to your registered email address.
            </p>

            {globalError && (
              <div className="mt-5 flex items-start gap-2.5 rounded-2xl bg-[#FDECEC] px-4 py-3 text-xs font-medium text-[#B42318]">
                <WarningCircle size={16} weight="fill" className="mt-0.5 shrink-0" />
                <span>{globalError}</span>
              </div>
            )}

            <form onSubmit={handleForgotRequest} className="mt-6 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="forgot-email"
                  className="block text-xs font-semibold text-[#191C1F]"
                >
                  Email address
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="rumi-input"
                />
              </div>

              <button
                type="submit"
                disabled={isBusy}
                className="rumi-pill-dark w-full px-6 py-3.5 text-sm"
              >
                <span>{isBusy ? "Sending code..." : "Send reset code"}</span>
              </button>
            </form>

            <button
              type="button"
              onClick={() => {
                setLocalError(null);
                setView("credentials");
              }}
              className="mt-4 min-h-[44px] w-full text-center text-xs font-semibold text-[#656B72] hover:text-[#191C1F]"
            >
              Back to sign in
            </button>
          </motion.div>
        )}

        {view === "forgot-reset" && (
          <motion.div
            key="signin-forgot-reset"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
          >
            <h1 className="font-display text-3xl font-bold tracking-[-0.03em] text-[#191C1F]">
              Set a new password
            </h1>
            <p className="mt-2 text-sm text-[#656B72]">
              {infoMessage || "Enter your reset code and choose a new password."}
            </p>

            {globalError && (
              <div className="mt-5 flex items-start gap-2.5 rounded-2xl bg-[#FDECEC] px-4 py-3 text-xs font-medium text-[#B42318]">
                <WarningCircle size={16} weight="fill" className="mt-0.5 shrink-0" />
                <span>{globalError}</span>
              </div>
            )}

            <form onSubmit={handleForgotReset} className="mt-6 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="reset-code"
                  className="block text-xs font-semibold text-[#191C1F]"
                >
                  Reset code
                </label>
                <input
                  id="reset-code"
                  type="text"
                  inputMode="numeric"
                  required
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value);
                    setResetCodeVerified(false);
                  }}
                  placeholder="123456"
                  className="rumi-input font-mono text-center text-base tracking-[0.25em]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="reset-password"
                  className="block text-xs font-semibold text-[#191C1F]"
                >
                  New password
                </label>
                <input
                  id="reset-password"
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="rumi-input"
                />
              </div>

              <button
                type="submit"
                disabled={isBusy}
                className="rumi-pill-dark w-full px-6 py-3.5 text-sm"
              >
                <span>{isBusy ? "Updating password..." : "Update password & sign in"}</span>
              </button>
            </form>

            <button
              type="button"
              onClick={() => {
                signIn.reset();
                setCode("");
                setNewPassword("");
                setResetCodeVerified(false);
                setLocalError(null);
                setView("credentials");
              }}
              className="mt-4 min-h-[44px] w-full text-center text-xs font-semibold text-[#656B72] hover:text-[#191C1F]"
            >
              Back to sign in
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </AuthShell>
  );
}
