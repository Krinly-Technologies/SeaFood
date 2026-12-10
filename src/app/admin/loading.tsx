// Rendered inside the admin shell, so the sidebar stays usable while a heavy
// page (orders, analytics, dispatch) loads instead of the click appearing to
// do nothing.
export default function AdminLoading() {
  return (
    <div className="animate-pulse space-y-4" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-56 rounded bg-surface-sunken" />
      <div className="grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="h-24 rounded-xl bg-surface-sunken" />
        ))}
      </div>
      <div className="h-72 rounded-xl bg-surface-sunken" />
    </div>
  );
}
