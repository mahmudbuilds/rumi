import type { Metadata } from "next";
import { AccountClient } from "@/components/AccountClient";

export const metadata: Metadata = {
  title: "Account — rumi",
  description:
    "Manage your rumi account, view your organized roommate pots, and track verified receipts.",
};

export default function AccountPage() {
  return <AccountClient />;
}
