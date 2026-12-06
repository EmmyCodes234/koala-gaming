"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "./AuthProvider";
import { PasswordStrengthChecklist } from "./PasswordSecurityForm";
import { KoalaIcon } from "./ScrabbleIcons";

export function ResetPasswordClient() {
  const router = useRouter();
  const params = useSearchParams();
  const code = params.get("code") ?? "";
  const { setAuthUser } = useAuth();

  const [checking, setChecking] = useState(true);
  const [valid, setValid] = useState(false);
  const [handle, setHandle] = useState("");
  const [invalidReason, setInvalidReason] = useState("");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  // Fallback resend recovery form if the link expired/missing
  const [recoveryId, setRecoveryId] = useState("");
  const [resendSending, setResendSending] = useState(false);
  const [resendMsg, setResendMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const verify = async () => {
      if (!code) {
        if (active) {
          setValid(false);
          setInvalidReason("This reset link is incomplete or missing.");
          setChecking(false);
        }
        return;
      }
      try {
        const res = await fetch(
          `/api/auth/reset-password?code=${encodeURIComponent(code)}`,
          { cache: "no-store" },
        );
        const data = (await res.json()) as {
          valid?: boolean;
          handle?: string;
          reason?: string;
        };
        if (!active) return;
        if (data.valid) {
          setValid(true);
          setHandle(data.handle ?? "");
        } else {
          setValid(false);
          setInvalidReason(
            data.reason ?? "This reset link has expired or has already been used.",
          );
        }
      } catch {
        if (active) {
          setValid(false);
          setInvalidReason("Could not check your reset link right now.");
        }
      } finally {
        if (active) setChecking(false);
      }
    };
    void verify();
    return () => {
      active = false;
    };
  }, [code]);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, newPassword, confirmPassword }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        user?: Parameters<typeof setAuthUser>[0];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error ?? "Could not reset password.");
        return;
      }
      if (data.user) {
        setAuthUser(data.user);
        window.dispatchEvent(new CustomEvent("koala-auth-changed", { detail: data.user }));
      }
      setDone(true);
    } catch {
      setErrorMsg("Could not reach the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestFreshLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recoveryId.trim()) return;
    setResendSending(true);
    setResendMsg(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: recoveryId.trim() }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      setResendMsg(
        res.ok
          ? data.message ?? "If an account matches, a new reset link is on the way."
          : data.error ?? "Could not send a new reset link right now.",
      );
    } catch {
      setResendMsg("Could not send a new reset link right now.");
    } finally {
      setResendSending(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#2B2926] px-4 py-10 text-[#F5F3EE] antialiased">
      <Link
        href="/"
        className="mb-6 inline-flex items-center gap-2.5 text-2xl font-bold tracking-[-0.03em] text-white"
        style={{ fontVariationSettings: '"wght" 780, "ROND" 100' }}
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-[#FFD200] text-[#141413]">
          <KoalaIcon size={20} />
        </span>
        <span>Koala.</span>
      </Link>

      <div className="w-full max-w-[440px] rounded-[20px] border border-white/[0.06] bg-[#262421] p-7 shadow-[0_20px_50px_rgba(0,0,0,0.4)]">
        {checking ? (
          <div className="space-y-3 py-4 text-center">
            <div className="mx-auto h-5 w-40 rounded-md bg-white/[0.08]" />
            <div className="mx-auto h-3 w-56 rounded-md bg-white/[0.05]" />
          </div>
        ) : done ? (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[14px] bg-[#229968]/20 text-lg font-extrabold text-[#4EE2A4]">
              ✓
            </div>
            <h1
              className="text-xl font-bold text-white"
              style={{ fontVariationSettings: '"wght" 760, "ROND" 100' }}
            >
              Password updated
            </h1>
            <p className="text-[13px] leading-relaxed text-[#9E998E]">
              Your password for <strong className="text-white">@{handle}</strong> has been updated,
              and any other devices have been signed out.
            </p>
            <button
              type="button"
              onClick={() => router.push("/play")}
              className="koala-btn-amber w-full cursor-pointer rounded-[12px] py-3 text-sm font-extrabold"
            >
              Continue to clubroom
            </button>
          </div>
        ) : !valid ? (
          <div className="space-y-4">
            <h1
              className="text-xl font-bold text-white"
              style={{ fontVariationSettings: '"wght" 760, "ROND" 100' }}
            >
              Link expired or invalid
            </h1>
            <p className="text-[13px] leading-relaxed text-[#C8C3B8]">{invalidReason}</p>

            <form onSubmit={handleRequestFreshLink} className="space-y-3 pt-1">
              <label
                htmlFor="koala-recovery-id"
                className="block text-[11.5px] font-semibold text-[#9E998E]"
              >
                Need a new link? Enter your handle or email
              </label>
              <input
                id="koala-recovery-id"
                type="text"
                required
                value={recoveryId}
                onChange={(e) => setRecoveryId(e.target.value)}
                placeholder="@handle or email address"
                className="w-full rounded-[10px] border border-white/[0.06] bg-[#21201D] px-3 py-2.5 text-[13px] text-white placeholder:text-[#6E6A61] focus:border-[#F5B800] focus:outline-none"
              />
              {resendMsg && (
                <p className="rounded-[10px] border border-white/[0.08] bg-[#21201D] px-3 py-2 text-xs text-[#C8C3B8]">
                  {resendMsg}
                </p>
              )}
              <button
                type="submit"
                disabled={resendSending}
                className="koala-btn-amber w-full cursor-pointer rounded-[12px] py-2.5 text-xs font-extrabold disabled:opacity-50"
              >
                {resendSending ? "Sending..." : "Send a new reset link"}
              </button>
            </form>

            <div className="pt-2 text-center">
              <Link href="/play" className="text-xs font-semibold text-[#9E998E] hover:text-white">
                Back to clubroom
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleReset} className="space-y-4">
            <div>
              <h1
                className="text-xl font-bold text-white"
                style={{ fontVariationSettings: '"wght" 760, "ROND" 100' }}
              >
                Choose a new password
              </h1>
              <p className="mt-1 text-xs text-[#9E998E]">
                Setting a new password for <strong className="text-white">@{handle}</strong>.
              </p>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-[10px] border border-[#E03E52]/40 bg-[#E03E52]/15 px-3 py-2 text-xs font-semibold text-[#FF8A98]"
              >
                {errorMsg}
              </div>
            )}

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="koala-reset-pw"
                  className="text-[11.5px] font-semibold text-[#9E998E]"
                >
                  New password
                </label>
                <button
                  type="button"
                  onClick={() => setShowPasswords((v) => !v)}
                  className="cursor-pointer text-[11px] font-bold text-[#9E998E] hover:text-white"
                >
                  {showPasswords ? "Hide" : "Show"}
                </button>
              </div>
              <input
                id="koala-reset-pw"
                type={showPasswords ? "text" : "password"}
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
                autoComplete="new-password"
                className="mt-1 w-full rounded-[10px] border border-white/[0.06] bg-[#21201D] px-3 py-2.5 text-[13px] text-white placeholder:text-[#6E6A61] focus:border-[#F5B800] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="koala-reset-confirm"
                className="text-[11.5px] font-semibold text-[#9E998E]"
              >
                Confirm new password
              </label>
              <input
                id="koala-reset-confirm"
                type={showPasswords ? "text" : "password"}
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your new password"
                autoComplete="new-password"
                className="mt-1 w-full rounded-[10px] border border-white/[0.06] bg-[#21201D] px-3 py-2.5 text-[13px] text-white placeholder:text-[#6E6A61] focus:border-[#F5B800] focus:outline-none"
              />
            </div>

            <PasswordStrengthChecklist
              password={newPassword}
              confirmPassword={confirmPassword}
            />

            <button
              type="submit"
              disabled={submitting}
              className="koala-btn-amber w-full cursor-pointer rounded-[12px] py-3 text-sm font-extrabold disabled:opacity-50"
            >
              {submitting ? "Updating password..." : "Save new password"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
