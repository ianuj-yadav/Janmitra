"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Logo } from "@/components/shared/logo";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { LanguageSwitcher } from "@/components/shared/language-switcher";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { api, ApiError } from "@/lib/api";
import { useLang } from "@/hooks/use-lang";
import { useAuthStore } from "@/store/auth";
import { toast } from "@/store/toast";
import { LANGUAGES } from "@/lib/i18n";
import type { AuthTokens } from "@/types";

const DEMO_ACCOUNTS = [
  { label: "Citizen", email: "demo@janmitra.ai", password: "Demo@123" },
  { label: "Admin", email: "admin@janmitra.ai", password: "Admin@123" },
  { label: "Officer", email: "officer@janmitra.ai", password: "Officer@123" },
];

export default function LoginPage() {
  const router = useRouter();
  const { t } = useLang();
  const { accessToken, setAuth } = useAuthStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (accessToken) router.replace("/dashboard");
  }, [accessToken, router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const tokens = await api<AuthTokens>("/auth/login", {
        method: "POST",
        body: { email, password },
        auth: false,
      });
      setAuth(tokens);
      toast.success(`Welcome back, ${tokens.user.name}!`);
      router.push(tokens.user.role === "citizen" ? "/dashboard" : "/admin");
    } catch (err) {
      const message = err instanceof ApiError ? err.message : t("common.error");
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="flex items-center justify-between px-4 py-4 sm:px-8">
        <Logo />
        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          <ThemeToggle />
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-8">
        <div className="w-full max-w-md">
          <div className="rounded-2xl border border-border bg-surface p-8 shadow-pop">
            <h1 className="text-2xl font-bold">{t("auth.loginTitle")}</h1>
            <p className="mt-1 text-sm text-foreground-muted">{t("auth.loginSubtitle")}</p>

            <form onSubmit={submit} className="mt-6 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">{t("auth.email")}</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">{t("auth.password")}</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
              {error && (
                <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive" role="alert">
                  {error}
                </p>
              )}
              <Button type="submit" variant="accent" className="w-full" loading={loading}>
                {t("auth.loginButton")}
              </Button>
            </form>

            <div className="mt-6 rounded-xl border border-border bg-surface-alt p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-foreground-muted">
                {t("auth.demoLogins")}
              </p>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword(acc.password);
                    }}
                    className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground-muted transition-colors hover:border-primary hover:text-primary"
                  >
                    {acc.label}
                  </button>
                ))}
              </div>
            </div>

            <p className="mt-6 text-center text-sm text-foreground-muted">
              {t("auth.noAccount")}{" "}
              <Link href="/register" className="font-semibold text-primary hover:underline">
                {t("nav.getStarted")}
              </Link>
            </p>
          </div>
          <p className="mt-4 text-center text-xs text-foreground-muted">
            {LANGUAGES.length} languages · AI chat · eligibility · OCR documents
          </p>
        </div>
      </main>
    </div>
  );
}
