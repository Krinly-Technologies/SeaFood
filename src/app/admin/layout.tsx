import type { Metadata } from "next";

import AdminNav from "@/components/admin/AdminNav";
import { getSessionUser } from "@/lib/auth/dal";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Annai Admin" },
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  // Shell data only. Layouts do not re-render on every navigation and cannot stop
  // a nested segment from rendering, so authorization lives in each page's own
  // requireAdmin() call — not here.
  const user = await getSessionUser();

  // /admin/login is inside this segment and is reached while signed out.
  if (!user || user.role !== "admin") {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-dvh flex-col bg-surface-muted lg:flex-row">
      <AdminNav name={user.fullName} email={user.email} />
      <div className="min-w-0 flex-1">
        <div className="mx-auto max-w-7xl space-y-6 px-5 py-6 lg:px-8 lg:py-8">{children}</div>
      </div>
    </div>
  );
}
