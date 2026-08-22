"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, BellOff, CheckCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { useLang } from "@/hooks/use-lang";
import { toast } from "@/store/toast";
import type { NotificationsResponse } from "@/types";

export default function NotificationsPage() {
  const { t } = useLang();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["notifications", "all"],
    queryFn: () => api<NotificationsResponse>("/users/me/notifications"),
  });

  const markRead = useMutation({
    mutationFn: (id: string) =>
      api<{ id: string; is_read: boolean }>(`/notifications/${id}/read`, { method: "PATCH" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: () => toast.error(t("common.error")),
  });

  const items = data?.items ?? [];

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{t("notifications.title")}</h1>
          {data && data.unread_count > 0 && (
            <p className="mt-1 text-sm text-foreground-muted">
              {data.unread_count} {t("notifications.unread")}
            </p>
          )}
        </div>
        <Badge variant="primary">{items.length} total</Badge>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
            <BellOff className="h-10 w-10 text-grey-soft" aria-hidden />
            <p className="text-sm text-foreground-muted">{t("notifications.empty")}</p>
          </CardContent>
        </Card>
      ) : (
        <ul className="space-y-3">
          {items.map((n) => (
            <li key={n.id}>
              <Card
                className={
                  n.is_read ? "opacity-75" : "border-l-4 border-l-accent"
                }
              >
                <CardContent className="flex items-start gap-3 p-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-alt text-primary">
                    <Bell className="h-5 w-5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold">{n.title}</p>
                      <Badge variant="default">{n.type.replace(/_/g, " ")}</Badge>
                      {!n.is_read && <Badge variant="accent">{t("notifications.unread")}</Badge>}
                    </div>
                    <p className="mt-1 text-sm text-foreground-muted">{n.body}</p>
                    <div className="mt-2 flex items-center gap-3">
                      <p className="text-xs text-grey-deep">{formatDateTime(n.created_at)}</p>
                      {typeof n.data?.scheme_id === "string" && (
                        <Link
                          href={`/schemes/${n.data.scheme_id}`}
                          className="text-xs font-medium text-info-navy hover:underline dark:text-lightblue-soft"
                        >
                          {t("schemes.viewDetails")} →
                        </Link>
                      )}
                    </div>
                  </div>
                  {!n.is_read && (
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={markRead.isPending && markRead.variables === n.id}
                      onClick={() => markRead.mutate(n.id)}
                    >
                      <CheckCheck className="h-4 w-4" aria-hidden />
                      {t("notifications.markRead")}
                    </Button>
                  )}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
