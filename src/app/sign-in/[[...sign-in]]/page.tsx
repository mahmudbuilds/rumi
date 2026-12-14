import { Suspense } from "react";
import { CustomSignIn } from "@/components/auth/CustomSignIn";

export default function SignInPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[100dvh] items-center justify-center bg-white">
          <div className="h-8 w-8 animate-pulse rounded-full bg-[#191C1F]/15" />
        </div>
      }
    >
      <CustomSignIn />
    </Suspense>
  );
}
