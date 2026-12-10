// The product page uses the light theme, so it gets its own skeleton instead of
// inheriting /shop's navy one.
export default function ProductLoading() {
  return (
    <main className="min-h-dvh bg-ivory" aria-busy="true" aria-label="Loading product">
      <div className="mx-auto grid max-w-6xl animate-pulse gap-8 px-4 py-8 sm:px-6 lg:grid-cols-2">
        <div className="aspect-square rounded-2xl bg-ink/[0.06]" />
        <div className="space-y-4">
          <div className="h-8 w-2/3 rounded bg-ink/[0.08]" />
          <div className="h-4 w-1/3 rounded bg-ink/[0.06]" />
          <div className="h-20 rounded bg-ink/[0.05]" />
          <div className="h-12 rounded-full bg-ink/[0.08]" />
        </div>
      </div>
    </main>
  );
}
