"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, CalendarClock, Users, Building2, ClipboardCheck, FileBarChart,
  LockKeyhole, ScrollText, Settings, LogOut, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/shared/logo";
import type { NavIcon, NavItem } from "./nav-config";
import { useLogout } from "./use-logout";

const ICONS: Record<NavIcon, LucideIcon> = {
  dashboard: LayoutDashboard,
  attendance: CalendarClock,
  employees: Users,
  departments: Building2,
  regularization: ClipboardCheck,
  reports: FileBarChart,
  payroll: LockKeyhole,
  audit: ScrollText,
  settings: Settings,
};

export function isActive(pathname: string, href: string) {
  const roots = ["/employee", "/manager", "/hr"];
  if (roots.includes(href)) return pathname === href;
  return pathname === href || pathname.startsWith(href + "/");
}

export function SidebarNav({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  const logout = useLogout();
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center border-b px-5">
        <Logo />
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto p-3" aria-label="Main">
        {items.map((item) => {
          const Icon = ICONS[item.icon];
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="size-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t p-3">
        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <LogOut className="size-4" />
          Logout
        </button>
      </div>
    </div>
  );
}
