"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition } from "react";
import { HexBadge } from "@/components/ui/Ornaments";

/** Shown inside the normal header and footer when a page fails. Only Next's opaque digest is shown, never the error text. */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  // refresh() refetches the server part that failed; reset() alone would only re-render the same failure
  const retry = () =>
    startTransition(() => {
      router.refresh();
      reset();
    });
  return (
    <div className="container-site flex min-h-[70vh] items-center justify-center py-20">
      <div className="w-full max-w-[640px]" role="alert">
        <HexBadge h={44} tone="sage" innerClassName="px-10 py-12 text-center sm:px-16">
          <p className="script text-[34px] text-leaf">A small hiccup</p>
          <h1 className="text-[clamp(2.6rem,7vw,5rem)] leading-[0.9]">Something went wrong</h1>
          <p className="mt-3 text-[13.5px] text-forest/75">We couldn&apos;t load this page. Please try again in a moment.</p>
          {error.digest && <p className="mt-2 text-[12px] text-forest/75">Reference: {error.digest}</p>}
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button type="button" onClick={retry} className="btn">
              Try again
            </button>
            <Link href="/" className="btn btn-forest">
              Back home
            </Link>
          </div>
        </HexBadge>
      </div>
    </div>
  );
}
