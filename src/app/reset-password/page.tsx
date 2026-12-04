import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetPasswordClient } from "@/components/ResetPasswordClient";

export const metadata: Metadata = {
  title: "Reset Password",
  description: "Choose a new password for your Koala account.",
};

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#2B2926]" />}>
      <ResetPasswordClient />
    </Suspense>
  );
}
