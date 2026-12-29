"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Bell, Menu, Search, LogOut, Settings, ChevronRight } from "lucide-react";
import type { Role } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { NAV, ROLE_LABEL, SEGMENT_TITLES } from "./nav-config";
import { SidebarNav } from "./sidebar";
import { useLogout } from "./use-logout";

export interface Notification {
  id: string;
  title: string;
  body: string;
  href: string;
}

interface Props {
  user: { name: string; employeeCode: string; role: Role; email: string; departmentName: string | null };
  notifications: Notification[];
}

function initials(name: string) {
  return name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
}

function useBreadcrumb() {
  const pathname = usePathname();
  const parts = pathname.split("/").filter(Boolean);
  const crumbs = parts.map((p, i) => ({
    href: "/" + parts.slice(0, i + 1).join("/"),
    label: SEGMENT_TITLES[p] ?? (/^[0-9a-f-]{36}$/.test(p) ? "Details" : p),
  }));
  const title = crumbs.length <= 1 ? "Dashboard" : crumbs[crumbs.length - 1].label;
  return { crumbs, title };
}

export function Topbar({ user, notifications }: Props) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const router = useRouter();
  const logout = useLogout();
  const { crumbs, title } = useBreadcrumb();
  const searchTarget = user.role === "HR_ADMIN" ? "/hr/employees" : user.role === "MANAGER" ? "/manager/employees" : null;

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur sm:px-6">
      <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open navigation">
        <Menu className="size-5" />
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-72 p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SidebarNav items={NAV[user.role]} onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="min-w-0 flex-1">
        <nav aria-label="Breadcrumb" className="hidden items-center gap-1 text-xs text-muted-foreground sm:flex">
          {crumbs.map((c, i) => (
            <span key={c.href} className="flex items-center gap-1">
              {i > 0 && <ChevronRight className="size-3" />}
              {i < crumbs.length - 1 ? <Link href={c.href} className="hover:text-foreground">{c.label}</Link> : <span className="text-foreground/80">{c.label}</span>}
            </span>
          ))}
        </nav>
        <h1 className="truncate text-sm font-semibold sm:text-[0.95rem]">{title}</h1>
      </div>

      {searchTarget && (
        <form
          className="relative hidden md:block"
          onSubmit={(e) => {
            e.preventDefault();
            router.push(`${searchTarget}?q=${encodeURIComponent(q.trim())}`);
          }}
          role="search"
        >
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search employees…" className="h-8 w-56 pl-8" aria-label="Search employees" />
        </form>
      )}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="relative" aria-label={`Notifications (${notifications.length})`}>
            <Bell className="size-4.5" />
            {notifications.length > 0 && (
              <span className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] leading-4 font-semibold text-white">
                {notifications.length > 9 ? "9+" : notifications.length}
              </span>
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-80">
          <DropdownMenuLabel className="flex items-center justify-between">
            Notifications
            {notifications.length > 0 && <Badge variant="secondary">{notifications.length}</Badge>}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {notifications.length === 0 ? (
            <p className="px-2 py-6 text-center text-sm text-muted-foreground">You’re all caught up.</p>
          ) : (
            <div className="max-h-80 overflow-y-auto">
              {notifications.map((n) => (
                <DropdownMenuItem key={n.id} asChild>
                  <Link href={n.href} className="flex flex-col items-start gap-0.5 py-2">
                    <span className="text-sm font-medium">{n.title}</span>
                    <span className="text-xs text-muted-foreground">{n.body}</span>
                  </Link>
                </DropdownMenuItem>
              ))}
            </div>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="flex items-center gap-2.5 rounded-lg px-1.5 py-1 text-left hover:bg-muted" aria-label="Open user menu">
            <Avatar className="size-8">
              <AvatarFallback className="bg-accent text-xs font-semibold text-accent-foreground">{initials(user.name)}</AvatarFallback>
            </Avatar>
            <span className="hidden leading-tight sm:block">
              <span className="block text-sm font-medium">{user.name}</span>
              <span className="block text-xs text-muted-foreground">{user.employeeCode} · {ROLE_LABEL[user.role]}</span>
            </span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel>
            <p className="text-sm font-medium">{user.name}</p>
            <p className="text-xs font-normal text-muted-foreground">{user.email}</p>
            <p className="mt-1 text-xs font-normal text-muted-foreground">
              {user.employeeCode} · {ROLE_LABEL[user.role]}{user.departmentName ? ` · ${user.departmentName}` : ""}
            </p>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/settings"><Settings className="size-4" /> Settings</Link>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={logout}>
            <LogOut className="size-4" /> Logout
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
