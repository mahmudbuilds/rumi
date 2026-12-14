import { Suspense } from "react";
import { PotDetailClient } from "@/components/PotDetailClient";

export default async function PotDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-5 py-16 sm:px-6">
          <div className="rumi-card h-56 animate-pulse p-8" />
        </div>
      }
    >
      <PotDetailClient slug={slug} />
    </Suspense>
  );
}
