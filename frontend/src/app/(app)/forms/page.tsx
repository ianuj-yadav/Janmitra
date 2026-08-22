"use client";

import { useState } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ClipboardList, FileSignature, Search, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api, getQuery } from "@/lib/api";
import { useLang } from "@/hooks/use-lang";
import type { Paginated, Scheme } from "@/types";

const PAGE_SIZE = 24;

export default function FormsListPage() {
  const { t } = useLang();
  const [searchInput, setSearchInput] = useState("");
  const [q, setQ] = useState("");

  // reuse the scheme explorer data source (active schemes only)
  const { data, isLoading } = useQuery({
    queryKey: ["forms", "schemes", q],
    queryFn: () =>
      api<Paginated<Scheme>>(
        `/schemes${getQuery({ page: 1, page_size: PAGE_SIZE, q: q || undefined, is_active: true })}`
      ),
    placeholderData: keepPreviousData,
  });

  const items = data?.items ?? [];

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setQ(searchInput.trim());
  };

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold sm:text-3xl">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-light/40 text-primary-deep dark:bg-primary/20 dark:text-primary-light">
              <FileSignature className="h-5 w-5" aria-hidden />
            </span>
            {t("forms.title")}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-foreground-muted">
            {t("forms.subtitle")}
          </p>
        </div>
        <form onSubmit={submitSearch} className="flex w-full max-w-md gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-grey-deep" aria-hidden />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t("forms.searchPlaceholder")}
              className="pl-9"
              aria-label={t("forms.searchPlaceholder")}
            />
          </div>
          <Button type="submit" variant="primary">
            <Search className="h-4 w-4" aria-hidden />
          </Button>
        </form>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[...Array(6)].map((_, i) => (
            <Skeleton key={i} className="h-48" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <Sparkles className="h-8 w-8 text-grey-soft" aria-hidden />
            <p className="text-sm text-foreground-muted">{t("forms.noResults")}</p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSearchInput("");
                setQ("");
              }}
            >
              {t("schemes.title")}
            </Button>
          </CardContent>
        </Card>
      ) : (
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
              <CardContent className="flex-1">
                {scheme.description && (
                  <p className="line-clamp-3 text-sm text-foreground-muted">{scheme.description}</p>
                )}
              </CardContent>
              <CardFooter>
                <Link href={`/forms/${scheme.id}`} className="w-full">
                  <Button variant="accent" size="sm" className="w-full">
                    <ClipboardList className="h-4 w-4" aria-hidden />
                    {t("forms.startApplication")}
                  </Button>
                </Link>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
