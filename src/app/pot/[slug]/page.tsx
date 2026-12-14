import { Suspense } from "react";
import { PotDetailClient } from "@/components/PotDetailClient";

async function PotPageLoader({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <PotDetailClient slug={slug} />;
}

export default function PotDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] bg-[#F5F6F8] px-5 pt-28 sm:px-6">
          <div className="mx-auto max-w-4xl">
            <div className="rumi-surface h-64 animate-pulse p-8" />
          </div>
        </div>
      }
    >
      <PotPageLoader params={params} />
    </Suspense>
  );
}
