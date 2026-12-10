// Instant feedback while /shop and /shop/category/[slug] fetch the catalogue
// from Supabase. Without a loading boundary, a tap on a category pill or a
// search did nothing visible until the whole page had been fetched, which read
// as the site hanging.
export default function ShopLoading() {
  return (
    <main
      className="navy-texture min-h-dvh"
      aria-busy="true"
      aria-label="Loading today's catch"
    >
      <div className="mx-auto max-w-6xl animate-pulse px-4 py-6 sm:px-6">
        <div className="h-28 rounded-2xl bg-white/[0.06]" />
        <div className="mt-6 flex flex-wrap gap-2">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="h-11 w-28 rounded-full bg-white/[0.06]" />
          ))}
        </div>
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="overflow-hidden rounded-2xl border border-navy-line">
              <div className="aspect-square bg-white/[0.06]" />
              <div className="space-y-2 p-3">
                <div className="h-4 w-3/4 rounded bg-white/[0.08]" />
                <div className="h-3 w-1/2 rounded bg-white/[0.06]" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
