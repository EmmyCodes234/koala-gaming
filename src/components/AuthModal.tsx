"use client";

import { useEffect, useState } from "react";
import { COUNTRIES } from "@/lib/countries";
import { PublicUser } from "@/server/authStore";
import { CountryFlag } from "./CountryFlag";
import { KoalaIcon, PlusTileIcon, SearchTileIcon } from "./ScrabbleIcons";

export function AuthModal({
  open,
  initialTab = "signup",
  onClose,
  onSuccess,
}: {
  open: boolean;
  initialTab?: "signin" | "signup";
  onClose: () => void;
  onSuccess: (user: PublicUser) => void;
}) {
  const [tab, setTab] = useState<"signin" | "signup">(initialTab);

  // Sign up fields
  const [handle, setHandle] = useState("");
  const [handleStatus, setHandleStatus] = useState<{
    checking: boolean;
    available?: boolean;
    reason?: string;
  }>({ checking: false });
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [countryCode, setCountryCode] = useState("NG");
  const [countryOpen, setCountryOpen] = useState(false);
  const [countrySearch, setCountrySearch] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Sign in fields
  const [loginHandle, setLoginHandle] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // Forgot password view
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotIdentifier, setForgotIdentifier] = useState("");
  const [forgotNotice, setForgotNotice] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
    setForgotMode(false);
    setForgotNotice(null);
    setErrorMsg(null);
  }, [initialTab, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // Live debounced handle availability check
  useEffect(() => {
    if (tab !== "signup") return;
    const trimmed = handle.trim();
    if (!trimmed) {
      setHandleStatus({ checking: false });
      return;
    }

    setHandleStatus({ checking: true });
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/auth/check-handle?handle=${encodeURIComponent(trimmed)}`,
        );
        const data = (await res.json()) as { available: boolean; reason?: string };
        setHandleStatus({
          checking: false,
          available: data.available,
          reason: data.reason,
        });
      } catch {
        setHandleStatus({ checking: false });
      }
    }, 240);

    return () => clearTimeout(timer);
  }, [handle, tab]);

  if (!open) return null;

  const filteredCountries = COUNTRIES.filter(
    (c) =>
      c.name.toLowerCase().includes(countrySearch.toLowerCase()) ||
      c.code.toLowerCase().includes(countrySearch.toLowerCase()),
  );

  const selectedCountry =
    COUNTRIES.find((c) => c.code === countryCode) ?? COUNTRIES[0];

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (password !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          handle,
          fullName,
          email,
          countryCode,
          password,
          confirmPassword,
        }),
      });
      const data = (await res.json()) as { user?: PublicUser; error?: string };
      if (!res.ok || !data.user) {
        setErrorMsg(data.error ?? "Could not create account.");
        setSubmitting(false);
        return;
      }
      window.dispatchEvent(new CustomEvent("koala-auth-changed", { detail: data.user }));
      onSuccess(data.user);
      onClose();
    } catch {
      setErrorMsg("Network error creating account.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          handle: loginHandle,
          password: loginPassword,
        }),
      });
      const data = (await res.json()) as { user?: PublicUser; error?: string };
      if (!res.ok || !data.user) {
        setErrorMsg(data.error ?? "Invalid handle or password.");
        setSubmitting(false);
        return;
      }
      window.dispatchEvent(new CustomEvent("koala-auth-changed", { detail: data.user }));
      onSuccess(data.user);
      onClose();
    } catch {
      setErrorMsg("Network error signing in.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setForgotNotice(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: forgotIdentifier.trim() }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "Could not send a reset link right now.");
      } else {
        setForgotNotice(
          data.message ?? "If an account matches that handle or email, a reset link is on the way.",
        );
      }
    } catch {
      setErrorMsg("Could not reach the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Account"
        className="w-full max-w-[440px] rounded-[20px] border border-white/[0.06] bg-[#262421] p-7 text-white shadow-[0_20px_50px_rgba(0,0,0,0.5)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#F5B800] text-[#181715]">
              <KoalaIcon size={19} />
            </span>
            <h3
              className="text-xl font-bold tracking-tight text-white"
              style={{ fontVariationSettings: '"wght" 760, "ROND" 100' }}
            >
              {forgotMode ? "Reset password" : tab === "signup" ? "Create account" : "Sign in"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-[10px] bg-white/[0.06] text-white transition hover:bg-white/[0.1]"
          >
            <PlusTileIcon size={15} className="rotate-45" />
          </button>
        </div>

        {/* Auth Switcher */}
        {!forgotMode && (
          <div className="mt-4 grid grid-cols-2 gap-1 rounded-[10px] bg-[#21201D] p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setTab("signup");
                setErrorMsg(null);
              }}
              className={`cursor-pointer rounded-[8px] py-2 transition ${
                tab === "signup" ? "bg-white/[0.06] text-white" : "text-[#9E998E]"
              }`}
            >
              Sign up
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("signin");
                setErrorMsg(null);
              }}
              className={`cursor-pointer rounded-[8px] py-2 transition ${
                tab === "signin" ? "bg-white/[0.06] text-white" : "text-[#9E998E]"
              }`}
            >
              Sign in
            </button>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mt-3 rounded-[10px] border border-[#E03E52]/30 bg-[#E03E52]/12 px-3.5 py-2.5 text-[12.5px] font-semibold text-[#FF8A98]"
          >
            {errorMsg}
          </div>
        )}

        {tab === "signup" ? (
          <form onSubmit={handleSignUp} className="mt-4 space-y-3">
            {/* Handle with live availability check */}
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="koala-signup-handle" className="text-[11.5px] font-semibold text-[#9E998E]">
                  Handle
                </label>
                {handle.trim().length > 0 && (
                  <span
                    className={`text-[11px] font-bold ${
                      handleStatus.checking
                        ? "text-[#9E998E]"
                        : handleStatus.available
                          ? "text-[#4EE2A4]"
                          : "text-[#FF7B8B]"
                    }`}
                  >
                    {handleStatus.checking
                      ? "Checking..."
                      : handleStatus.available
                        ? "Available"
                        : handleStatus.reason ?? "Unavailable"}
                  </span>
                )}
              </div>
              <input
                id="koala-signup-handle"
                type="text"
                required
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="your_handle"
                autoComplete="username"
                className="mt-1.5 w-full rounded-[10px] border border-white/[0.06] bg-[#21201D] px-3 py-2.5 text-[13px] text-white placeholder:text-[#8E897F] focus:border-[#F5B800] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="koala-signup-name" className="text-[11.5px] font-semibold text-[#9E998E]">
                  Full name
                </label>
                <input
                  id="koala-signup-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Morgan"
                  autoComplete="name"
                  className="mt-1.5 w-full rounded-[10px] border border-white/[0.06] bg-[#21201D] px-3 py-2.5 text-[13px] text-white placeholder:text-[#8E897F] focus:border-[#F5B800] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="koala-signup-email" className="text-[11.5px] font-semibold text-[#9E998E]">
                  Email
                </label>
                <input
                  id="koala-signup-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  autoComplete="email"
                  className="mt-1.5 w-full rounded-[10px] border border-white/[0.06] bg-[#21201D] px-3 py-2.5 text-[13px] text-white placeholder:text-[#8E897F] focus:border-[#F5B800] focus:outline-none"
                />
              </div>
            </div>

            {/* Country Dropdown with Real Flags */}
            <div className="relative">
              <label className="text-[11.5px] font-semibold text-[#9E998E]">Country</label>
              <button
                type="button"
                onClick={() => setCountryOpen((v) => !v)}
                className="mt-1.5 flex w-full cursor-pointer items-center justify-between rounded-[10px] border border-white/[0.06] bg-[#21201D] px-3 py-2.5 text-[13px] text-white"
              >
                <span className="flex items-center gap-2">
                  <CountryFlag code={selectedCountry.code} size={18} />
                  <span>{selectedCountry.name}</span>
                </span>
                <span className="text-[10px] text-[#9E998E]">Change</span>
              </button>

              {countryOpen && (
                <div className="absolute right-0 bottom-full left-0 z-30 mb-1 overflow-hidden rounded-[12px] border border-white/[0.12] bg-[#21201D] shadow-2xl">
                  <div className="relative border-b border-white/[0.08] p-2">
                    <SearchTileIcon
                      size={13}
                      className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[#8C877D]"
                    />
                    <input
                      type="text"
                      value={countrySearch}
                      onChange={(e) => setCountrySearch(e.target.value)}
                      placeholder="Search country..."
                      className="w-full rounded-[8px] bg-[#2B2926] py-1.5 pr-3 pl-7 text-xs text-white focus:outline-none"
                    />
                  </div>
                  <div className="max-h-44 overflow-y-auto p-1">
                    {filteredCountries.map((c) => (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => {
                          setCountryCode(c.code);
                          setCountryOpen(false);
                        }}
                        className={`flex w-full cursor-pointer items-center gap-2.5 rounded-[8px] px-2.5 py-1.5 text-left text-xs transition hover:bg-[#33312D] ${
                          c.code === countryCode ? "bg-[#383531] font-bold text-white" : "text-[#D8D3C8]"
                        }`}
                      >
                        <CountryFlag code={c.code} size={17} />
                        <span>{c.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="text-[11.5px] font-semibold text-[#9E998E]">Password</label>
                <PasswordInput
                  required
                  minLength={8}
                  value={password}
                  onChange={setPassword}
                  placeholder="8+ chars, letter & number"
                  autoComplete="new-password"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-[11.5px] font-semibold text-[#9E998E]">Confirm</label>
                  {confirmPassword.length > 0 && confirmPassword !== password && (
                    <span className="text-[10px] font-bold text-[#FF7B8B]">Mismatch</span>
                  )}
                </div>
                <PasswordInput
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  placeholder="Repeat password"
                  autoComplete="new-password"
                />
              </div>
            </div>

            <PasswordStrengthMeter password={password} />

            <button
              type="submit"
              disabled={
                submitting ||
                handleStatus.available === false ||
                !isStrongPassword(password) ||
                password !== confirmPassword
              }
              className="koala-btn-amber mt-2 w-full cursor-pointer rounded-[12px] py-3 text-sm font-extrabold disabled:opacity-50"
            >
              {submitting ? "Creating account..." : "Create account"}
            </button>

            <p className="pt-1 text-center text-[10.5px] text-[#9E998E]">
              By signing up you agree to our{" "}
              <a href="/terms" className="underline hover:text-white">
                Terms
              </a>{" "}
              and{" "}
              <a href="/privacy" className="underline hover:text-white">
                Privacy Policy
              </a>
              .
            </p>
          </form>
        ) : forgotMode ? (
          <form onSubmit={handleForgotSubmit} className="mt-4 space-y-3.5">
            <p className="text-xs leading-relaxed text-[#C8C3B8]">
              Enter your handle or email address and we&apos;ll send a link to choose a new password.
            </p>
            <div>
              <label htmlFor="koala-forgot-id" className="text-[11.5px] font-semibold text-[#9E998E]">
                Handle or email
              </label>
              <input
                id="koala-forgot-id"
                type="text"
                required
                value={forgotIdentifier}
                onChange={(e) => setForgotIdentifier(e.target.value)}
                placeholder="@handle or you@example.com"
                className="mt-1.5 w-full rounded-[10px] border border-white/[0.06] bg-[#21201D] px-3 py-2.5 text-[13px] text-white placeholder:text-[#8E897F] focus:border-[#F5B800] focus:outline-none"
              />
            </div>

            {forgotNotice && (
              <div className="rounded-[10px] border border-[#229968]/40 bg-[#229968]/15 px-3 py-2 text-xs font-semibold text-[#9BE7C4]">
                {forgotNotice}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="koala-btn-amber w-full cursor-pointer rounded-[12px] py-3 text-sm font-extrabold disabled:opacity-50"
            >
              {submitting ? "Sending..." : "Send reset link"}
            </button>

            <button
              type="button"
              onClick={() => {
                setForgotMode(false);
                setForgotNotice(null);
                setErrorMsg(null);
              }}
              className="w-full cursor-pointer py-1 text-center text-xs font-semibold text-[#9E998E] hover:text-white"
            >
              Back to sign in
            </button>
          </form>
        ) : (
          <form onSubmit={handleSignIn} className="mt-4 space-y-3.5">
            <div>
              <label htmlFor="koala-signin-handle" className="text-[11.5px] font-semibold text-[#9E998E]">
                Handle
              </label>
              <input
                id="koala-signin-handle"
                type="text"
                required
                value={loginHandle}
                onChange={(e) => setLoginHandle(e.target.value)}
                placeholder="your_handle"
                autoComplete="username"
                className="mt-1.5 w-full rounded-[10px] border border-white/[0.06] bg-[#21201D] px-3 py-2.5 text-[13px] text-white placeholder:text-[#8E897F] focus:border-[#F5B800] focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="text-[11.5px] font-semibold text-[#9E998E]">Password</label>
                <button
                  type="button"
                  onClick={() => {
                    setForgotIdentifier(loginHandle);
                    setForgotMode(true);
                    setForgotNotice(null);
                    setErrorMsg(null);
                  }}
                  className="cursor-pointer text-[11px] font-bold text-[#F5B800] hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <PasswordInput
                required
                value={loginPassword}
                onChange={setLoginPassword}
                placeholder="Your password"
                autoComplete="current-password"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="koala-btn-amber mt-2 w-full cursor-pointer rounded-[12px] py-3 text-sm font-extrabold disabled:opacity-50"
            >
              {submitting ? "Signing in..." : "Sign in"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

function isStrongPassword(password: string): boolean {
  return password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);
}

function PasswordInput({
  value,
  onChange,
  placeholder,
  required,
  minLength,
  autoComplete,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  required?: boolean;
  minLength?: number;
  autoComplete?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative mt-1">
      <input
        type={visible ? "text" : "password"}
        required={required}
        minLength={minLength}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className="w-full rounded-[10px] border border-white/[0.06] bg-[#21201D] py-2.5 pr-12 pl-3 text-[13px] text-white placeholder:text-[#6E6A61] focus:border-[#F5B800] focus:outline-none"
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded-[6px] px-1.5 py-0.5 text-[10px] font-bold text-[#9E998E] transition hover:bg-white/[0.08] hover:text-white"
      >
        {visible ? "Hide" : "Show"}
      </button>
    </div>
  );
}

function PasswordStrengthMeter({ password }: { password: string }) {
  if (!password) return null;
  const hasLen = password.length >= 8;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasBonus = password.length >= 12 && /[^A-Za-z0-9]/.test(password);
  const score = [hasLen, hasLetter, hasDigit, hasBonus].filter(Boolean).length;
  const label = score <= 1 ? "Weak" : score === 2 ? "Fair" : score === 3 ? "Strong" : "Very strong";
  const barColor =
    score <= 1
      ? "bg-[#E03E52]"
      : score === 2
        ? "bg-[#F5B800]"
        : "bg-[#229968]";

  return (
    <div className="space-y-1.5 pt-0.5">
      <div className="flex items-center justify-between text-[10.5px]">
        <span className="text-[#9E998E]">
          Requirements: <strong className={hasLen ? "text-[#4EE2A4]" : "text-[#C8C3B8]"}>8+ chars</strong> ·{" "}
          <strong className={hasLetter ? "text-[#4EE2A4]" : "text-[#C8C3B8]"}>letter</strong> ·{" "}
          <strong className={hasDigit ? "text-[#4EE2A4]" : "text-[#C8C3B8]"}>number</strong>
        </span>
        <span className="font-bold text-[#D8D3C8]">{label}</span>
      </div>
      <div className="grid grid-cols-4 gap-1">
        {[0, 1, 2, 3].map((idx) => (
          <span
            key={idx}
            className={`h-1 rounded-full transition-colors ${
              idx < score ? barColor : "bg-white/[0.08]"
            }`}
          />
        ))}
      </div>
    </div>
  );
}
