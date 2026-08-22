"use client";

import { useState } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Filter, Search, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api, getQuery } from "@/lib/api";
import { INDIAN_STATES, formatDate } from "@/lib/utils";
import { useLang } from "@/hooks/use-lang";
import type { Paginated, Scheme, SchemeCategory } from "@/types";

const PAGE_SIZE = 12;

export default function SchemesPage() {
  const { t } = useLang();
  const [q, setQ] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [category, setCategory] = useState("");
  const [state, setState] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [showFilters, setShowFilters] = useState(false);

  const { data: categories } = useQuery({
    queryKey: ["categories"],
    queryFn: () => api<{ items: SchemeCategory[] }>("/schemes/categories"),
  });

  const { data, isLoading } = useQuery({
    queryKey: ["schemes", { q, category, state, status, page }],
    queryFn: () =>
      api<Paginated<Scheme>>(
        `/schemes${getQuery({
          page,
          page_size: PAGE_SIZE,
          category: category || undefined,
          state: state || undefined,
          q: q || undefined,
          is_active: status === "inactive" ? undefined : true,
        })}`
      ),
    placeholderData: keepPreviousData,
  });

  const totalPages = data?.total_pages ?? Math.ceil((data?.total ?? 0) / PAGE_SIZE) ?? 1;
  const items = data?.items ?? [];

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setQ(searchInput.trim());
    setPage(1);
  };

  const resetFilters = () => {
    setSearchInput("");
    setQ("");
    setCategory("");
    setState("");
    setStatus("");
    setPage(1);
  };

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{t("schemes.title")}</h1>
          <p className="mt-1 text-sm text-foreground-muted">
            {data ? `${data.total} ${t("schemes.results")}` : t("common.loading")}
          </p>
        </div>
        <form onSubmit={submitSearch} className="flex w-full max-w-md gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-grey-deep" aria-hidden />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t("schemes.searchPlaceholder")}
              className="pl-9"
              aria-label={t("schemes.searchPlaceholder")}
            />
          </div>
          <Button type="submit" variant="primary">
            <Search className="h-4 w-4" aria-hidden />
          </Button>
        </form>
      </div>

      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        {/* filter sidebar */}
        <div>
          <button
            className="mb-3 flex w-full items-center justify-between rounded-xl border border-border bg-surface px-4 py-3 text-sm font-semibold lg:hidden"
            onClick={() => setShowFilters(!showFilters)}
            aria-expanded={showFilters}
          >
            <span className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-primary" aria-hidden />
              {t("schemes.filters")}
            </span>
            <ChevronRight className={`h-4 w-4 transition-transform ${showFilters ? "rotate-90" : ""}`} aria-hidden />
          </button>
          <div className={`${showFilters ? "block" : "hidden"} space-y-4 rounded-xl border border-border bg-surface p-4 lg:block`}>
            <div className="space-y-1.5">
              <Label htmlFor="category">{t("schemes.category")}</Label>
              <Select
                id="category"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">{t("schemes.allCategories")}</option>
                {(categories?.items ?? []).map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.icon ? `${c.icon} ` : ""}
                    {c.name}
                    {c.scheme_count ? ` (${c.scheme_count})` : ""}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="state">{t("schemes.state")}</Label>
              <Select
                id="state"
                value={state}
                onChange={(e) => {
                  setState(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">{t("schemes.allStates")}</option>
                {INDIAN_STATES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="status">{t("schemes.status")}</Label>
              <Select
                id="status"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All</option>
                <option value="active">Active</option>
                <option value="closing_soon">Closing soon</option>
                <option value="inactive">Inactive</option>
              </Select>
            </div>
            <Button variant="outline" size="sm" className="w-full" onClick={resetFilters}>
              Reset filters
            </Button>
          </div>
        </div>

        {/* results grid */}
        <div>
          {isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {[...Array(6)].map((_, i) => (
                <Skeleton key={i} className="h-56" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
                <Sparkles className="h-8 w-8 text-grey-soft" aria-hidden />
                <p className="text-sm text-foreground-muted">{t("schemes.noResults")}</p>
                <Button variant="secondary" size="sm" onClick={resetFilters}>
                  Reset filters
                </Button>
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((scheme) => (
                  <Card key={scheme.id} className="flex flex-col transition-shadow hover:shadow-pop">
                    <CardHeader className="flex-row items-start justify-between space-y-0">
                      <CardTitle className="text-base leading-snug">
                        {scheme.name}
                        {scheme.name_hi && (
                          <span className="mt-0.5 block text-xs font-normal text-foreground-muted">
                            {scheme.name_hi}
                          </span>
                        )}
                      </CardTitle>
                      {scheme.category && <Badge variant="primary">{scheme.category}</Badge>}
                    </CardHeader>
                    <CardContent className="flex-1 space-y-2">
                      {scheme.description && (
                        <p className="line-clamp-3 text-sm text-foreground-muted">{scheme.description}</p>
                      )}
                      {scheme.deadline && (
                        <p className="text-xs font-medium text-accent-deep">
                          {t("schemes.deadline")}: {formatDate(scheme.deadline)}
                        </p>
                      )}
                    </CardContent>
                    <CardFooter>
                      <Link href={`/schemes/${scheme.id}`} className="w-full">
                        <Button variant="secondary" size="sm" className="w-full">
                          {t("schemes.viewDetails")}
                        </Button>
                      </Link>
                    </CardFooter>
                  </Card>
                ))}
              </div>

              {/* pagination */}
              {totalPages > 1 && (
                <div className="mt-8 flex items-center justify-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden />
                    Prev
                  </Button>
                  <span className="px-3 text-sm font-medium text-foreground-muted">
                    Page {page} / {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    aria-label="Next page"
                  >
                    Next
                    <ChevronRight className="h-4 w-4" aria-hidden />
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
