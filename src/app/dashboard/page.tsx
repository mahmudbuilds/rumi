import type { Metadata } from "next";
import { DashboardClient } from "@/components/DashboardClient";

export const metadata: Metadata = {
  title: "Dashboard — rumi",
  description:
    "Manage your roommate pots, track live bill shares, and launch electricity, Wi-Fi, or rent splits.",
};

export default function DashboardPage() {
  return <DashboardClient />;
}
