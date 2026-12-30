import type { Metadata } from "next";
import { BetaTesterAdminClient } from "@/components/admin/BetaTesterAdminClient";

export const metadata: Metadata = {
  title: "Beta testers — Koala",
  robots: { index: false, follow: false },
};

export default function BetaTestersAdminPage() {
  return <BetaTesterAdminClient />;
}
