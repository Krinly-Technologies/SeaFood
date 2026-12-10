// Rendered inside the account shell (ShopNav + bottom tab bar stay put), so
// moving between Account and My Orders responds immediately.
export default function AccountLoading() {
  return (
    <main className="min-h-[70vh] bg-ivory" aria-busy="true" aria-label="Loading">
      <div className="mx-auto max-w-3xl animate-pulse space-y-4 px-4 py-8 sm:px-6">
        <div className="h-8 w-48 rounded bg-ink/[0.08]" />
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="h-24 rounded-xl bg-ink/[0.05]" />
        ))}
      </div>
    </main>
  );
}
