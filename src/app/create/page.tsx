import { Suspense } from "react";
import { CreatePotForm } from "@/components/CreatePotForm";

export default function CreatePotPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] bg-[#F5F6F8] px-4 pt-24 sm:px-6 sm:pt-28">
          <div className="mx-auto max-w-3xl">
            <div className="rumi-surface h-72 animate-pulse p-8" />
          </div>
        </div>
      }
    >
      <CreatePotForm />
    </Suspense>
  );
}
