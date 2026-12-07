import Image from "next/image";
import Link from "next/link";

export default function AuthShell({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="relative flex min-h-dvh items-center justify-center px-5 py-12">
      <div
        aria-hidden
        className="absolute inset-0 bg-surface-muted bg-[url('/assets/textures/coastal-texture.webp')] bg-cover bg-center opacity-40"
      />
      <div className="absolute inset-0 bg-surface-muted/70" aria-hidden />
      <div className="relative w-full max-w-sm space-y-6">
        <Link href="/" className="flex items-center justify-center gap-2.5">
          <Image
            src="/assets/brand/logo.jpeg"
            alt=""
            width={36}
            height={36}
            className="h-9 w-9 rounded-full object-cover ring-1 ring-ink/10"
          />
          <span className="font-display text-lg font-medium tracking-tight text-ink">
            Annai Fish World
          </span>
        </Link>

        <div className="rounded-xl border border-line bg-surface p-6 shadow-xs">
          <div className="mb-5 space-y-1">
            <h1 className="font-display text-xl font-medium tracking-tight text-text-strong">
              {title}
            </h1>
            {description && <p className="text-sm text-text-muted">{description}</p>}
          </div>
          {children}
        </div>
      </div>
    </main>
  );
}
