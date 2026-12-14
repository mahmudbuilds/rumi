import Link from "next/link";
import { ArrowLeft, Compass } from "@phosphor-icons/react/dist/ssr";

export default function NotFound() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#F5F6F8] px-5 pb-28 text-center">
      <div className="rumi-surface w-full max-w-md p-7 sm:p-9">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#191C1F] text-white">
          <Compass size={28} weight="bold" />
        </div>
        <h1 className="font-display mt-5 text-2xl font-bold tracking-[-0.03em] text-[#191C1F]">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-[#525860]">
          That link doesn&apos;t match any active pot or page on rumi.
        </p>
        <div className="mt-6 flex flex-col justify-center gap-2.5 sm:flex-row">
          <Link
            href="/pots"
            className="rumi-pill-dark w-full px-6 py-3 text-sm sm:w-auto"
          >
            <span>Browse Campus Pots</span>
          </Link>
          <Link
            href="/"
            className="rumi-pill-outline w-full px-6 py-3 text-sm sm:w-auto"
          >
            <ArrowLeft size={15} weight="bold" />
            <span>Back to home</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
