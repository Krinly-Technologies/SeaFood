import MobileBottomNav from "@/components/storefront/MobileBottomNav";
import ShopNav from "@/components/storefront/ShopNav";

// Shared app shell for every signed-in customer page under /account except
// /account/password, which sits outside this route group and keeps the
// centered AuthShell instead (a second header there would just duplicate the
// one AuthShell already renders). Putting the shell here, once, means a new
// page under /account/(shell) gets ShopNav + the mobile tab bar for free
// instead of each page having to remember to import both.
export default function AccountShellLayout({
  children,
}: LayoutProps<"/account">) {
  return (
    <>
      <ShopNav />
      {children}
      <MobileBottomNav />
    </>
  );
}
