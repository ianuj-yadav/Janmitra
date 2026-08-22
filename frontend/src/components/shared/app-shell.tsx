"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  BookmarkCheck,
  ClipboardList,
  FileCheck2,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  Users,
  X,
} from "lucide-react";

import { Logo } from "@/components/shared/logo";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { LanguageSwitcher } from "@/components/shared/language-switcher";
import { RegisterSW } from "@/components/shared/register-sw";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/skeleton";
import { api, getQuery } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/auth";
import { useUiStore } from "@/store/ui";
import type { NotificationsResponse, User } from "@/types";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/chat", label: "AI Chat", icon: MessageCircle },
  { href: "/schemes", label: "Schemes", icon: BookmarkCheck },
  { href: "/forms", label: "Form Assistant", icon: ClipboardList },
  { href: "/eligibility", label: "Eligibility", icon: FileCheck2 },
  { href: "/documents", label: "Documents", icon: Sparkles },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/profile", label: "Profile", icon: UserIcon },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { accessToken, user, hydrated, setUser, logout } = useAuthStore();
  const { sidebarOpen, setSidebarOpen } = useUiStore();

  // Auth guard (client-side)
  useEffect(() => {
    if (hydrated && !accessToken) {
      router.replace("/login");
    }
  }, [hydrated, accessToken, router]);

  // Keep the stored user fresh (profile + bookmarks come from /users/me)
  const { data: me } = useQuery({
    queryKey: ["me"],
    queryFn: () => api<User>("/users/me"),
    enabled: Boolean(accessToken),
    staleTime: 60_000,
  });
  useEffect(() => {
    if (me) setUser(me);
  }, [me, setUser]);

  const { data: notifications } = useQuery({
    queryKey: ["notifications", "count"],
    queryFn: () => api<NotificationsResponse>(`/users/me/notifications${getQuery({ unread_only: true })}`),
    enabled: Boolean(accessToken),
    refetchInterval: 60_000,
  });
  const unread = notifications?.unread_count ?? 0;

  const isStaff = user?.role === "admin" || user?.role === "officer" || user?.role === "super_admin";

  if (!hydrated || !accessToken) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  const navLink = (href: string, label: string, Icon: typeof Bell, mobile = false) => {
    const active = pathname === href || pathname.startsWith(`${href}/`);
    return (
      <Link
        key={href}
        href={href}
        onClick={() => mobile && setSidebarOpen(false)}
        className={cn(
          "flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-sm font-medium transition-colors",
          active
            ? "bg-primary-light/30 text-primary-dark dark:bg-primary/20 dark:text-primary-light"
            : "text-foreground-muted hover:bg-surface-alt hover:text-foreground",
          mobile && "px-4 py-3 text-base"
        )}
        aria-current={active ? "page" : undefined}
      >
        <Icon className="h-5 w-5 shrink-0" aria-hidden />
        {label}
        {href === "/notifications" && unread > 0 && (
          <span className="ml-auto rounded-full bg-destructive px-2 py-0.5 text-xs font-semibold text-[#f6f6f6]">
            {unread}
          </span>
        )}
      </Link>
    );
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-primary-dark text-[#f6f6f6]">
      <div className="flex h-16 items-center justify-between px-4">
        <Logo light />
        <button
          className="rounded-lg p-1 text-[#c4af93] hover:text-[#f6f6f6] lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close menu"
        >
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="App navigation">
        {NAV.map((item) =>
          navLink(item.href, item.label, item.icon)
        )}
        {isStaff && (
          <>
            <p className="px-3 pb-1 pt-4 text-xs font-semibold uppercase tracking-wider text-[#83664b]">
              Officer
            </p>
            {navLink("/admin", "Admin Console", ShieldCheck)}
          </>
        )}
      </nav>
      <div className="border-t border-[#5c4134] p-3">
        <button
          onClick={() => {
            logout();
            router.push("/login");
          }}
          className="flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-sm font-medium text-[#c4af93] transition-colors hover:bg-[#273f27] hover:text-[#f6f6f6]"
        >
          <LogOut className="h-5 w-5" aria-hidden />
          Log out
        </button>
        <div className="mt-2 flex items-center gap-2 rounded-[10px] bg-[#273f27] px-3 py-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-sm font-bold text-[#faf9f7]">
            {user?.name?.charAt(0).toUpperCase() ?? "?"}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{user?.name}</p>
            <p className="truncate text-xs text-[#c4af93]">{user?.role}</p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      {/* PWA service worker (production only) */}
      <RegisterSW />

      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 lg:block">
        {sidebarContent}
      </aside>

      {/* mobile drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-[#161616]/60 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85%] shadow-pop">
            {sidebarContent}
          </div>
        </div>
      )}

      <div className="lg:pl-64">
        {/* topbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-background/90 px-4 backdrop-blur sm:px-6">
          <button
            className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-border lg:hidden"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" aria-hidden />
          </button>
          <div className="flex items-center gap-2 text-sm text-foreground-muted">
            <Users className="h-4 w-4 text-primary" aria-hidden />
            <span className="hidden sm:inline">JanMitra AI · Citizen Services</span>
            <span className="sm:hidden">JanMitra</span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <LanguageSwitcher />
            <ThemeToggle />
            <Link
              href="/notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-[10px] border border-border bg-surface text-foreground-muted hover:text-foreground"
              aria-label={`Notifications (${unread} unread)`}
            >
              <Bell className="h-4 w-4" aria-hidden />
              {unread > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-[#f6f6f6]">
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </Link>
          </div>
        </header>
        <main className="min-h-[calc(100vh-4rem)]">{children}</main>
      </div>
    </div>
  );
}
