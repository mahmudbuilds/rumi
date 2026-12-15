import { Suspense } from "react";
import { HouseholdsClient } from "@/components/HouseholdsClient";

export default function HouseholdsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] bg-[#F5F6F8] px-4 pt-24 sm:px-8 sm:pt-28">
          <div className="mx-auto max-w-[1120px]">
            <div className="rumi-surface h-64 animate-pulse p-8" />
          </div>
        </div>
      }
    >
      <HouseholdsClient />
    </Suspense>
  );
}
