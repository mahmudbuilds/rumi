import type { Metadata } from "next";
import { PotsDirectoryClient } from "@/components/PotsDirectoryClient";

export const metadata: Metadata = {
  title: "Campus Pots — rumi",
  description:
    "Browse live electricity, shared Wi-Fi data, and house bill pots or track the pots you organized.",
};

export default function PotsPage() {
  return <PotsDirectoryClient />;
}
