"use client";

import { useEffect } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { SITE } from "@/lib/site";

// Catches anything a page or nested layout throws (a Supabase hiccup, a
// service that throws "Could not load products: …", a client render error).
// Before this existed, any such error dropped the visitor on Next's bare
// default error screen with no way back except the browser's back button.
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest =
    error instanceof Error && "digest" in error && typeof error.digest === "string"
      ? error.digest
      : null;

  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-6 py-20 text-center">
      <h1 className="font-display text-3xl text-ink">Something went wrong</h1>
      <p className="max-w-md text-sm text-ink/70">
        We couldn&apos;t load this page just now. This is usually a brief connection problem, so
        please try again. If it keeps happening, call us on{" "}
        <a href={SITE.phoneHref} className="font-medium text-ink underline">
          {SITE.phoneDisplay}
        </a>
        .
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button onClick={() => retry()}>Try again</Button>
        <Button asChild variant="secondary">
          <Link href="/">Go to home page</Link>
        </Button>
      </div>
      {digest && <p className="text-xs text-ink/40">Reference: {digest}</p>}
    </main>
  );
}
