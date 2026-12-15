import { Suspense } from "react";
import { HouseholdDetailClient } from "@/components/HouseholdDetailClient";

async function HouseholdPageLoader({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <HouseholdDetailClient slug={slug} />;
}

export default function HouseholdDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] bg-[#F5F6F8] px-4 pt-24 sm:px-6 sm:pt-28">
          <div className="mx-auto max-w-4xl">
            <div className="rumi-surface h-64 animate-pulse p-8" />
          </div>
        </div>
      }
    >
      <HouseholdPageLoader params={params} />
    </Suspense>
  );
}
