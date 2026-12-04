import type { Metadata } from "next";
import { SettingsClient } from "@/components/SettingsClient";

export const metadata: Metadata = {
  title: "Settings & Preferences",
  description:
    "Customize Koala Scrabble gameplay defaults, board themes, spectator rack visibility, audio, and account security.",
};

export default function SettingsPage() {
  return <SettingsClient />;
}
