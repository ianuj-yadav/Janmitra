"use client";

import { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Flame,
  MessageSquare,
  ShieldAlert,
  ShieldCheck,
  Timer,
  TrendingUp,
  Users,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import { useAuthStore } from "@/store/auth";
import { toast } from "@/store/toast";
import type {
  AdminSummary,
  AdminUserRow,
  DistrictRow,
  Paginated,
  TrendingSchemeRow,
} from "@/types";

/* recharts is lazy-loaded (separate chunk) — citizen pages never download it */
const TopSearchedChart = dynamic(
  () => import("./charts").then((m) => m.TopSearchedChart),
  { ssr: false, loading: () => <Skeleton className="h-72 w-full" /> }
);
const UsersByStateChart = dynamic(
  () => import("./charts").then((m) => m.UsersByStateChart),
  { ssr: false, loading: () => <Skeleton className="h-72 w-full" /> }
);

const CHART_COLORS = ["#7aa95d", "#8347ed", "#ec8e39", "#347aea", "#e978c2", "#b2c176"];

function StatCard({
  icon: Icon,
  label,
  value,
  sub,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string | number;
  sub?: string;
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wide text-foreground-muted">
            {label}
          </p>
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-light/40 text-primary-deep dark:bg-primary/20 dark:text-primary-light">
            <Icon className="h-4 w-4" aria-hidden />
          </span>
        </div>
        <p className="mt-2 text-2xl font-extrabold tabular-nums">{value}</p>
        {sub && <p className="mt-1 text-xs text-foreground-muted">{sub}</p>}
      </CardContent>
    </Card>
  );
}

export default function AdminPage() {
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const [userSearch, setUserSearch] = useState("");

  const allowed = user?.role === "admin" || user?.role === "officer" || user?.role === "super_admin";

  const { data: summary } = useQuery({
    queryKey: ["admin", "summary"],
    queryFn: () => api<AdminSummary>("/admin/analytics/summary"),
    enabled: allowed,
  });
  const { data: trending } = useQuery({
    queryKey: ["admin", "schemes-trending"],
    queryFn: () => api<{ items: TrendingSchemeRow[] }>("/admin/analytics/schemes-trending"),
    enabled: allowed,
  });
  const { data: districts } = useQuery({
    queryKey: ["admin", "districts"],
    queryFn: () => api<{ items: DistrictRow[] }>("/admin/analytics/districts"),
    enabled: allowed,
  });
  const { data: users, isLoading: usersLoading } = useQuery({
    queryKey: ["admin", "users", userSearch],
    queryFn: () =>
      api<Paginated<AdminUserRow>>(
        `/admin/users?page=1&page_size=20${userSearch ? `&q=${encodeURIComponent(userSearch)}` : ""}`
      ),
    enabled: allowed,
  });

  const toggleStatus = useMutation({
    mutationFn: (u: AdminUserRow) =>
      api<{ id: string; is_active: boolean }>(`/admin/users/${u.id}/status`, {
        method: "PATCH",
        body: { is_active: !u.is_active },
      }),
    onSuccess: () => {
      toast.success("User status updated");
      void queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
    },
    onError: () => toast.error("Could not update user (admin role required)"),
  });

  if (!allowed) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
            <ShieldAlert className="h-10 w-10 text-destructive" aria-hidden />
            <p className="text-lg font-semibold">Access denied</p>
            <p className="text-sm text-foreground-muted">
              This console is available to admin and officer accounts only.
            </p>
            <Link href="/dashboard">
              <Button variant="secondary" size="sm">Back to dashboard</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const topSearched = (summary?.top_searched ?? []).map((s) => ({
    name: s.term.length > 18 ? `${s.term.slice(0, 17)}…` : s.term,
    full: s.term,
    count: s.count,
  }));
  const districtData = (districts?.items ?? []).map((d) => ({
    name: d.state.length > 12 ? `${d.state.slice(0, 11)}…` : d.state,
    users: d.users,
  }));

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold sm:text-3xl">
            <ShieldCheck className="h-7 w-7 text-primary" aria-hidden />
            Admin Analytics
          </h1>
          <p className="mt-1 text-sm text-foreground-muted">
            Platform overview · signed in as {user?.name} ({user?.role})
          </p>
        </div>
        <Badge variant="primary">Live data</Badge>
      </div>

      {/* stat cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {!summary ? (
          [...Array(5)].map((_, i) => <Skeleton key={i} className="h-28" />)
        ) : (
          <>
            <StatCard icon={Users} label="Total users" value={summary.total_users.toLocaleString("en-IN")} />
            <StatCard icon={TrendingUp} label="Active schemes" value={summary.active_schemes} />
            <StatCard icon={MessageSquare} label="Chats today" value={summary.chats_today} sub={`${summary.total_chat_messages ?? 0} all-time messages`} />
            <StatCard icon={Timer} label="Avg response" value={summary.avg_response_time_ms != null ? `${summary.avg_response_time_ms} ms` : "—"} />
            <StatCard icon={Activity} label="Avg AI confidence" value={summary.avg_ai_confidence != null ? `${Math.round(summary.avg_ai_confidence * 100)}%` : "—"} />
          </>
        )}
      </div>

      {/* charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Top searched terms</CardTitle>
          </CardHeader>
          <CardContent>
            {topSearched.length > 0 ? (
              <TopSearchedChart data={topSearched} />
            ) : (
              <p className="py-16 text-center text-sm text-foreground-muted">No search data yet.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Users by state</CardTitle>
          </CardHeader>
          <CardContent>
            {districtData.length > 0 ? (
              <UsersByStateChart data={districtData} />
            ) : (
              <p className="py-16 text-center text-sm text-foreground-muted">No state data yet.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* trending schemes */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Flame className="h-5 w-5 text-accent" aria-hidden />
            Trending schemes (last 7 days)
          </CardTitle>
        </CardHeader>
        <CardContent>
          {(trending?.items ?? []).length === 0 ? (
            <p className="py-6 text-center text-sm text-foreground-muted">No trending data yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {(trending?.items ?? []).map((s, i) => (
                <li key={s.scheme_id} className="flex items-center gap-3 py-2.5">
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                    style={{ background: CHART_COLORS[i % CHART_COLORS.length] }}
                  >
                    {i + 1}
                  </span>
                  <Link href={`/schemes/${s.scheme_id}`} className="flex-1 truncate text-sm font-medium hover:text-primary">
                    {s.name}
                  </Link>
                  <span className="text-sm tabular-nums text-foreground-muted">
                    {s.view_count.toLocaleString("en-IN")} views
                  </span>
                  {s.trend_delta != null && (
                    <Badge variant={s.trend_delta >= 0 ? "success" : "destructive"}>
                      {s.trend_delta >= 0 ? "▲" : "▼"} {Math.abs(s.trend_delta).toFixed(1)}%
                    </Badge>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* users table */}
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base">User management</CardTitle>
          <Input
            value={userSearch}
            onChange={(e) => setUserSearch(e.target.value)}
            placeholder="Search name, email, phone…"
            className="max-w-xs"
            aria-label="Search users"
          />
        </CardHeader>
        <CardContent>
          {usersLoading ? (
            <div className="space-y-3">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <caption className="sr-only">Platform users</caption>
                <thead>
                  <tr className="border-b border-border text-left">
                    <th scope="col" className="px-3 py-2.5 font-semibold">Name</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Email</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Role</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">State</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Joined</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Status</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {(users?.items ?? []).map((u) => (
                    <tr key={u.id} className="border-b border-border last:border-0 hover:bg-surface-alt/50">
                      <td className="px-3 py-2.5 font-medium">{u.name}</td>
                      <td className="px-3 py-2.5 text-foreground-muted">{u.email ?? "—"}</td>
                      <td className="px-3 py-2.5">
                        <Badge variant={u.role === "citizen" ? "default" : "info"}>{u.role}</Badge>
                      </td>
                      <td className="px-3 py-2.5 text-foreground-muted">{u.state ?? "—"}</td>
                      <td className="px-3 py-2.5 text-foreground-muted">{formatDate(u.created_at)}</td>
                      <td className="px-3 py-2.5">
                        <Badge variant={u.is_active ? "success" : "destructive"}>
                          {u.is_active ? "active" : "disabled"}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <Button
                          variant={u.is_active ? "outline" : "primary"}
                          size="sm"
                          loading={toggleStatus.isPending && toggleStatus.variables?.id === u.id}
                          onClick={() => toggleStatus.mutate(u)}
                        >
                          {u.is_active ? "Deactivate" : "Activate"}
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {(users?.items ?? []).length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-3 py-8 text-center text-foreground-muted">
                        No users found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              {users && users.total > users.items.length && (
                <p className="mt-3 text-right text-xs text-foreground-muted">
                  Showing {users.items.length} of {users.total} users
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
