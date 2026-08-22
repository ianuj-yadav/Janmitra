"use client";

import Link from "next/link";
import { RefreshCw, WifiOff } from "lucide-react";

import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { useLang } from "@/hooks/use-lang";

export default function OfflinePage() {
  const { t } = useLang();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
      <Logo />
      <span className="mt-10 flex h-16 w-16 items-center justify-center rounded-full bg-surface-alt text-grey-deep">
        <WifiOff className="h-8 w-8" aria-hidden />
      </span>
      <h1 className="mt-5 text-2xl font-bold sm:text-3xl">{t("offline.title")}</h1>
      <p className="mt-2 max-w-md text-sm text-foreground-muted">{t("offline.body")}</p>
      <p className="mt-1 max-w-md text-xs text-foreground-muted">{t("offline.hint")}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button variant="primary" onClick={() => window.location.reload()}>
          <RefreshCw className="h-4 w-4" aria-hidden />
          {t("offline.retry")}
        </Button>
        <Link href="/schemes">
          <Button variant="outline">{t("offline.schemes")}</Button>
        </Link>
      </div>
    </div>
  );
}
