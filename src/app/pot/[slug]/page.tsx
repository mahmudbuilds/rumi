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
        <div className="mx-auto max-w-4xl px-5 py-16 sm:px-6">
          <div className="rumi-card h-56 animate-pulse p-8" />
        </div>
      }
    >
      <PotPageLoader params={params} />
    </Suspense>
  );
}
