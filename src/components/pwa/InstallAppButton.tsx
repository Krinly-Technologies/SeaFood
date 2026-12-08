"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";

// Chrome/Edge/Android fire this instead of showing their own install UI,
// so the page can offer its own button — but only once the browser has
// decided the site is actually installable (manifest + SW + engagement
// heuristics), which is why this renders nothing until that fires.
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // iOS Safari's own flag — there is no beforeinstallprompt event there.
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export default function InstallAppButton({
  theme = "light",
}: {
  theme?: "light" | "navy";
}) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(() => (typeof window !== "undefined" && isStandalone()));

  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed || !deferredPrompt) return null;

  const navy = theme === "navy";

  return (
    <button
      type="button"
      onClick={async () => {
        await deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === "accepted") setInstalled(true);
        setDeferredPrompt(null);
      }}
      className={
        navy
          ? "flex h-9 items-center gap-1.5 rounded-full border border-navy-line bg-white/5 px-3 text-xs font-medium text-navy-ivory transition hover:bg-white/10"
          : "flex h-9 items-center gap-1.5 rounded-full border border-ink/15 bg-ink/5 px-3 text-xs font-medium text-ink/80 transition hover:bg-ink/10"
      }
    >
      <Download className="size-3.5" />
      Install app
    </button>
  );
}
