"use client";

import { useState } from "react";

function PasswordField({
  value,
  onChange,
  placeholder,
  autoComplete,
  minLength,
  required,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  autoComplete?: string;
  minLength?: number;
  required?: boolean;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        type={visible ? "text" : "password"}
        required={required}
        minLength={minLength}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className="w-full rounded-[10px] border border-white/[0.1] bg-[#21201D] py-2.5 pr-13 pl-3 text-xs text-white placeholder:text-[#6E6A61] focus:border-[#F5B800] focus:outline-none"
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-[10px] font-bold text-[#9E998E] hover:text-white"
      >
        {visible ? "Hide" : "Show"}
      </button>
    </div>
  );
}

export function PasswordStrengthChecklist({
  password,
  confirmPassword,
}: {
  password: string;
  confirmPassword: string;
}) {
  if (!password && !confirmPassword) return null;

  const hasLength = password.length >= 8;
  const hasMix = /[A-Za-z]/.test(password) && /\d/.test(password);
  const matches = password.length > 0 && password === confirmPassword;

  const items = [
    { ok: hasLength, label: "At least 8 characters" },
    { ok: hasMix, label: "Includes a letter and a number" },
    { ok: matches, label: "Matches confirmation" },
  ];

  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-semibold">
      {items.map((item) => (
        <span
          key={item.label}
          className={item.ok ? "text-[#4EE2A4]" : "text-[#8C877D]"}
        >
          {item.ok ? "✓ " : "· "}
          {item.label}
        </span>
      ))}
    </div>
  );
}

export function PasswordSecurityForm({
  emailHint,
  onSignedOut,
}: {
  emailHint?: string;
  onSignedOut: () => void;
}) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setStatusMsg({ ok: false, text: "New passwords do not match." });
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/auth/security", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "change_password",
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setStatusMsg({ ok: false, text: data.error ?? "Could not update password." });
      } else {
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        setStatusMsg({
          ok: true,
          text: "Password updated. Other devices have been signed out.",
        });
      }
    } catch {
      setStatusMsg({ ok: false, text: "Could not reach the server. Please try again." });
    } finally {
      setBusy(false);
    }
  };

  const handleSendResetEmail = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ useSignedIn: true }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok) {
        setStatusMsg({ ok: false, text: data.error ?? "Could not send a reset email right now." });
      } else {
        setStatusMsg({
          ok: true,
          text: emailHint
            ? `Sent a reset link to ${emailHint}.`
            : "A password reset link has been sent to your email.",
        });
      }
    } catch {
      setStatusMsg({ ok: false, text: "Could not send a reset email right now." });
    } finally {
      setBusy(false);
    }
  };

  const handleSignOutEverywhere = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/auth/security", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "revoke_all_sessions" }),
      });
      if (res.ok) {
        onSignedOut();
      } else {
        setStatusMsg({ ok: false, text: "Could not sign out right now." });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-bold text-white">Password &amp; sign-in</h3>
          <p className="mt-0.5 text-[11px] text-[#9E998E]">
            Updating your password automatically signs out other devices.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleSendResetEmail}
            className="koala-btn-slate cursor-pointer rounded-[10px] px-3 py-2 text-xs font-bold disabled:opacity-50"
          >
            Email reset link
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleSignOutEverywhere}
            className="cursor-pointer rounded-[10px] border border-[#E03E52]/35 bg-[#E03E52]/15 px-3.5 py-2 text-xs font-bold text-[#FF8A98] transition hover:bg-[#E03E52]/25 disabled:opacity-50"
          >
            Sign out everywhere
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          role="alert"
          className={`rounded-[10px] border px-3 py-2 text-xs font-semibold ${
            statusMsg.ok
              ? "border-[#229968]/40 bg-[#229968]/15 text-[#4EE2A4]"
              : "border-[#E03E52]/40 bg-[#E03E52]/15 text-[#FF8A98]"
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      <form onSubmit={handleChangePassword} className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <PasswordField
            required
            value={currentPassword}
            onChange={setCurrentPassword}
            placeholder="Current password"
            autoComplete="current-password"
          />
          <PasswordField
            required
            minLength={8}
            value={newPassword}
            onChange={setNewPassword}
            placeholder="New password"
            autoComplete="new-password"
          />
          <PasswordField
            required
            minLength={8}
            value={confirmPassword}
            onChange={setConfirmPassword}
            placeholder="Confirm new password"
            autoComplete="new-password"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <PasswordStrengthChecklist
            password={newPassword}
            confirmPassword={confirmPassword}
          />
          <button
            type="submit"
            disabled={busy}
            className="koala-btn-amber ml-auto cursor-pointer rounded-[10px] px-4 py-2 text-xs font-extrabold disabled:opacity-50"
          >
            {busy ? "Saving..." : "Update password"}
          </button>
        </div>
      </form>
    </div>
  );
}
