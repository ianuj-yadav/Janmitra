"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  BadgeCheck,
  Bookmark,
  BookmarkCheck,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  FileText,
  ListChecks,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import { useLang } from "@/hooks/use-lang";
import { useAuthStore } from "@/store/auth";
import { toast } from "@/store/toast";
import type { User } from "@/types";

function renderCriteria(criteria: SchemeCriteria): string[] {
  if (!criteria) return [];
  if (Array.isArray(criteria)) {
    return criteria
      .map((c) =>
        typeof c === "string"
          ? c
          : c && typeof c === "object" && "description" in (c as Record<string, unknown>)
            ? String((c as Record<string, unknown>).description)
            : JSON.stringify(c)
      )
      .filter(Boolean);
  }
  return Object.entries(criteria).map(([key, value]) => {
    if (typeof value === "string") return `${key.replace(/_/g, " ")}: ${value}`;
    return `${key.replace(/_/g, " ")}: ${JSON.stringify(value)}`;
  });
}

type SchemeCriteria = Record<string, unknown> | unknown[] | null | undefined;

interface SchemeDetail {
  id: string;
  name: string;
  name_hi?: string | null;
  category: string | null;
  description?: string | null;
  benefits?: string | null;
  criteria?: SchemeCriteria;
  documents?: string[];
  apply_url?: string | null;
  deadline?: string | null;
  status?: string | null;
  tags?: string[];
  view_count?: number;
  related?: {
    id: string;
    name: string;
    name_hi?: string | null;
    category?: string | null;
    description?: string | null;
  }[];
}

export default function SchemeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { t } = useLang();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const [bookmarked, setBookmarked] = useState<boolean | null>(null);

  const { data: scheme, isLoading } = useQuery({
    queryKey: ["scheme", id],
    queryFn: () => api<SchemeDetail>(`/schemes/${id}`),
  });

  const { data: me } = useQuery({
    queryKey: ["me"],
    queryFn: () => api<User>("/users/me"),
    staleTime: 60_000,
  });

  const isBookmarked = bookmarked ?? Boolean(me?.bookmarks?.includes(id)) ?? false;

  const bookmarkMutation = useMutation({
    mutationFn: async (add: boolean) => {
      if (add) {
        return api<{ bookmarks: string[] }>("/users/me/bookmarks", {
          method: "POST",
          body: { scheme_id: id },
        });
      }
      return api<{ bookmarks: string[] }>(`/users/me/bookmarks/${id}`, { method: "DELETE" });
    },
    onSuccess: (res, added) => {
      setBookmarked(added);
      toast.success(added ? t("schemes.bookmarked") : "Removed from saved");
      if (me) setUser({ ...me, bookmarks: res.bookmarks });
      void queryClient.invalidateQueries({ queryKey: ["me"] });
    },
    onError: () => toast.error(t("common.error")),
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-4 sm:p-6">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-40" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (!scheme) {
    return (
      <div className="mx-auto max-w-5xl p-6 text-center">
        <p className="text-lg font-semibold">Scheme not found</p>
        <Link href="/schemes" className="mt-3 inline-block text-info-navy hover:underline dark:text-lightblue-soft">
          ← {t("schemes.title")}
        </Link>
      </div>
    );
  }

  const criteriaList = renderCriteria(scheme.criteria);

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <Link
        href="/schemes"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground-muted hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        {t("schemes.title")}
      </Link>

      <Card>
        <CardContent className="space-y-4 p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                {scheme.category && <Badge variant="primary">{scheme.category}</Badge>}
                {scheme.status && <Badge variant={scheme.status === "active" ? "success" : "warning"}>{scheme.status}</Badge>}
                {(scheme.tags ?? []).slice(0, 3).map((tag) => (
                  <Badge key={tag} variant="pink">{tag}</Badge>
                ))}
              </div>
              <h1 className="mt-3 text-2xl font-bold sm:text-3xl">{scheme.name}</h1>
              {scheme.name_hi && <p className="mt-1 text-lg text-foreground-muted">{scheme.name_hi}</p>}
            </div>
            <div className="flex shrink-0 gap-2">
              <Button
                variant={isBookmarked ? "secondary" : "outline"}
                onClick={() => bookmarkMutation.mutate(!isBookmarked)}
                loading={bookmarkMutation.isPending}
                aria-pressed={isBookmarked}
              >
                {isBookmarked ? (
                  <BookmarkCheck className="h-4 w-4 text-primary" aria-hidden />
                ) : (
                  <Bookmark className="h-4 w-4" aria-hidden />
                )}
                {isBookmarked ? t("schemes.bookmarked") : t("schemes.bookmark")}
              </Button>
            </div>
          </div>
          {scheme.description && (
            <p className="leading-relaxed text-foreground-muted">{scheme.description}</p>
          )}
          <div className="flex flex-wrap items-center gap-4 text-sm text-foreground-muted">
            {scheme.deadline && (
              <span className="inline-flex items-center gap-1.5 font-medium text-accent-deep">
                <CalendarClock className="h-4 w-4" aria-hidden />
                {t("schemes.deadline")}: {formatDate(scheme.deadline)}
              </span>
            )}
            <Link href={`/forms/${scheme.id}`}>
              <Button variant="accent">
                <ClipboardList className="h-4 w-4" aria-hidden />
                {t("forms.startApplication")}
              </Button>
            </Link>
            {scheme.apply_url && (
              <a href={scheme.apply_url} target="_blank" rel="noopener noreferrer">
                <Button variant="secondary">
                  {t("schemes.apply")}
                  <ExternalLink className="h-4 w-4" aria-hidden />
                </Button>
              </a>
            )}
            <Link href="/eligibility">
              <Button variant="secondary">
                <BadgeCheck className="h-4 w-4" aria-hidden />
                {t("nav.eligibility")}
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BadgeCheck className="h-5 w-5 text-primary" aria-hidden />
              {t("schemes.benefits")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="leading-relaxed text-foreground-muted">
              {scheme.benefits || scheme.description || "—"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ListChecks className="h-5 w-5 text-info-navy" aria-hidden />
              {t("schemes.criteria")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {criteriaList.length > 0 ? (
              <ul className="space-y-2">
                {criteriaList.map((c, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-foreground-muted">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                    {c}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-foreground-muted">—</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileText className="h-5 w-5 text-brown" aria-hidden />
            {t("schemes.documents")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {(scheme.documents ?? []).length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {(scheme.documents ?? []).map((d) => (
                <span
                  key={d}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-alt px-3 py-1 text-sm"
                >
                  <FileText className="h-3.5 w-3.5 text-brown" aria-hidden />
                  {d.replace(/_/g, " ")}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-sm text-foreground-muted">—</p>
          )}
          <Link href="/documents" className="mt-4 inline-block text-sm font-medium text-info-navy hover:underline dark:text-lightblue-soft">
            {t("documents.upload")} →
          </Link>
        </CardContent>
      </Card>

      {scheme.related && scheme.related.length > 0 && (
        <div>
          <h2 className="mb-3 text-lg font-semibold">{t("schemes.related")}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {scheme.related.slice(0, 6).map((r) => (
              <Link key={r.id} href={`/schemes/${r.id}`}>
                <Card className="h-full transition-shadow hover:shadow-pop">
                  <CardHeader>
                    <CardTitle className="text-sm leading-snug">{r.name}</CardTitle>
                  </CardHeader>
                  {r.description && (
                    <CardContent>
                      <p className="line-clamp-2 text-xs text-foreground-muted">{r.description}</p>
                    </CardContent>
                  )}
                </Card>
              </Link>
            ))}
          </div>
        </div>
      )}

      {!user && (
        <p className="text-center text-sm text-foreground-muted">
          <Link href="/login" className="font-medium text-primary hover:underline">
            {t("nav.login")}
          </Link>{" "}
          to save schemes and check eligibility.
        </p>
      )}
    </div>
  );
}
