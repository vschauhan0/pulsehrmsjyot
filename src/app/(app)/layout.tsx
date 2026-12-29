import { requirePageUser } from "@/lib/auth/session";
import { notificationsFor } from "@/services/dashboard.service";
import { SidebarNav } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { NAV } from "@/components/layout/nav-config";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  const notifications = await notificationsFor(user);
  return (
    <div className="min-h-svh">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 border-r bg-sidebar lg:block">
        <SidebarNav items={NAV[user.role]} />
      </aside>
      <div className="lg:pl-60">
        <Topbar
          user={{ name: user.name, employeeCode: user.employeeCode, role: user.role, email: user.email, departmentName: user.departmentName }}
          notifications={notifications}
        />
        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
