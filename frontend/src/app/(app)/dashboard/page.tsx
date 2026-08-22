"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BadgeCheck,
  Bell,
  FileSearch,
  MessageCircle,
  Sparkles,
  Target,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { formatDate, normalizeScore, profileCompleteness } from "@/lib/utils";
import { useAuthStore } from "@/store/auth";
import { useLang } from "@/hooks/use-lang";
import type { NotificationsResponse, RecommendedResponse } from "@/types";

function WelcomeCard() {
  const { t } = useLang();
  const user = useAuthStore((s) => s.user);
  const completeness = profileCompleteness(user?.profile);

  const { isLoading, error } = useQuery({
    queryKey: ["recommended"],
    queryFn: () => api<RecommendedResponse>("/schemes/recommended?limit=6"),
    retry: false,
  });

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-primary">
            {new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
          </p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
            {t("dash.welcome")}, {user?.name?.split(" ")[0] ?? "citizen"} 👋
          </h1>
          <p className="mt-1 text-sm text-foreground-muted">
            Here is what JanMitra AI found for you today.
          </p>
        </div>
        <div className="w-full max-w-xs">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">{t("dash.profileCompleteness")}</span>
            <span className="font-bold text-primary-deep dark:text-primary-light">{completeness}%</span>
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-surface-alt" role="progressbar" aria-valuenow={completeness} aria-valuemin={0} aria-valuemax={100}>
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${completeness}%` }}
            />
          </div>
          {completeness < 100 && (
            <Link href="/profile" className="mt-2 inline-block text-xs font-medium text-info-navy hover:underline dark:text-lightblue-soft">
              {t("dash.completeProfile")} →
            </Link>
          )}
        </div>
      </div>

      {(isLoading || error) && (
        <div className="border-t border-border bg-surface-alt/50 px-6 py-3 text-sm text-foreground-muted">
          {isLoading ? (
            t("common.loading")
          ) : (
            <span>
              {t("dash.completeProfile")}{" "}
              <Link href="/profile" className="font-medium text-info-navy hover:underline dark:text-lightblue-soft">
                {t("nav.profile")} →
              </Link>
            </span>
          )}
        </div>
      )}
    </Card>
  );
}

function RecommendedSchemes() {
  const { t } = useLang();
  const { data, isLoading } = useQuery({
    queryKey: ["recommended"],
    queryFn: () => api<RecommendedResponse>("/schemes/recommended?limit=6"),
    retry: false,
  });

  if (isLoading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[...Array(3)].map((_, i) => (
          <Skeleton key={i} className="h-44" />
        ))}
      </div>
    );
  }

  if (!data || data.items.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <Target className="h-8 w-8 text-grey-soft" aria-hidden />
          <p className="text-sm text-foreground-muted">{t("dash.completeProfile")}</p>
          <Link href="/profile">
            <Button variant="secondary" size="sm">{t("nav.profile")}</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {data.items.map((s) => (
        <Card key={s.scheme_id} className="flex flex-col">
          <CardHeader className="flex-row items-start justify-between space-y-0">
            <CardTitle className="text-base leading-snug">{s.name}</CardTitle>
            <Badge variant={s.eligible ? "success" : "warning"}>
              {normalizeScore(s.match_score)}% {t("dash.match")}
            </Badge>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-3">
            {s.benefits && (
              <p className="line-clamp-2 text-sm text-foreground-muted">{s.benefits}</p>
            )}
            {s.reasons.length > 0 && (
              <ul className="space-y-1">
                {s.reasons.slice(0, 2).map((r) => (
                  <li key={r} className="flex items-start gap-1.5 text-xs text-foreground-muted">
                    <BadgeCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                    {r}
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-auto flex gap-2 pt-2">
              {s.apply_url && (
                <a href={s.apply_url} target="_blank" rel="noopener noreferrer" className="flex-1">
                  <Button variant="accent" size="sm" className="w-full">
                    {t("schemes.apply")}
                  </Button>
                </a>
              )}
              <Link href={`/schemes/${s.scheme_id}`} className="flex-1">
                <Button variant="secondary" size="sm" className="w-full">
                  {t("schemes.viewDetails")}
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function RecentNotifications() {
  const { t } = useLang();
  const { data, isLoading } = useQuery({
    queryKey: ["notifications", "dashboard"],
    queryFn: () => api<NotificationsResponse>("/users/me/notifications"),
  });

  if (isLoading) return <Skeleton className="h-48" />;

  const items = data?.items.slice(0, 4) ?? [];
  if (items.length === 0) {
    return (
      <p className="px-5 pb-5 text-sm text-foreground-muted">{t("notifications.empty")}</p>
    );
  }

  return (
    <ul className="divide-y divide-border">
      {items.map((n) => (
        <li key={n.id} className="flex gap-3 px-5 py-3">
          <span
            className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.is_read ? "bg-grey-soft" : "bg-accent"}`}
            aria-hidden
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{n.title}</p>
            <p className="mt-0.5 line-clamp-2 text-xs text-foreground-muted">{n.body}</p>
            <p className="mt-1 text-xs text-grey-deep">{formatDate(n.created_at)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

const QUICK_ACTIONS = [
  { href: "/chat", icon: MessageCircle, label: "Ask JanMitra", desc: "AI chat in 10 languages", color: "bg-ai/10 text-ai-deep" },
  { href: "/eligibility", icon: BadgeCheck, label: "Check Eligibility", desc: "Match against all schemes", color: "bg-primary-light/40 text-primary-deep" },
  { href: "/documents", icon: FileSearch, label: "Upload Document", desc: "OCR your certificates", color: "bg-lightblue-light/50 text-info-navy" },
  { href: "/schemes", icon: Sparkles, label: "Explore Schemes", desc: "1,500+ schemes", color: "bg-accent/10 text-accent-deep" },
];

export default function DashboardPage() {
  const { t } = useLang();

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <WelcomeCard />

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t("dash.recommended")}</h2>
          <Link href="/schemes" className="flex items-center gap-1 text-sm font-medium text-info-navy hover:underline dark:text-lightblue-soft">
            {t("dash.viewAll")} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>
        <RecommendedSchemes />
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">{t("dash.quickActions")}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {QUICK_ACTIONS.map((a) => (
              <Link
                key={a.href}
                href={a.href}
                className="flex items-center gap-3 rounded-xl border border-border bg-surface-alt/50 p-4 transition-colors hover:border-primary"
              >
                <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${a.color}`}>
                  <a.icon className="h-5 w-5" aria-hidden />
                </span>
                <div>
                  <p className="text-sm font-semibold">{a.label}</p>
                  <p className="text-xs text-foreground-muted">{a.desc}</p>
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">{t("dash.recentNotifications")}</CardTitle>
            <Link href="/notifications" aria-label={t("dash.viewAll")}>
              <Bell className="h-4 w-4 text-foreground-muted hover:text-foreground" aria-hidden />
            </Link>
          </CardHeader>
          <RecentNotifications />
        </Card>
      </div>
    </div>
  );
}
