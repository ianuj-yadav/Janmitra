"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MailCheck } from "lucide-react";

import { Logo } from "@/components/shared/logo";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { LanguageSwitcher } from "@/components/shared/language-switcher";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { api, ApiError } from "@/lib/api";
import { LANGUAGES } from "@/lib/i18n";
import { useLang } from "@/hooks/use-lang";
import { useAuthStore } from "@/store/auth";
import { toast } from "@/store/toast";
import type { AuthTokens, RegisterResponse } from "@/types";

const DEMO_OTP = "123456";

export default function RegisterPage() {
  const router = useRouter();
  const { t } = useLang();
  const { accessToken, setAuth } = useAuthStore();

  const [step, setStep] = useState<"form" | "otp">("form");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState("en");
  const [otp, setOtp] = useState("");
  const [otpHint, setOtpHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const otpRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (accessToken) router.replace("/dashboard");
  }, [accessToken, router]);

  useEffect(() => {
    if (step === "otp") otpRef.current?.focus();
  }, [step]);

  const register = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api<RegisterResponse>("/auth/register", {
        method: "POST",
        auth: false,
        body: { name, email, phone, password, preferred_language: preferredLanguage },
      });
      setOtpHint(res.otp_hint ?? DEMO_OTP);
      setOtp(DEMO_OTP); // demo OTP prefilled
      setStep("otp");
      toast.info(res.message ?? t("auth.otpSubtitle"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.error"));
    } finally {
      setLoading(false);
    }
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const tokens = await api<AuthTokens>("/auth/verify-otp", {
        method: "POST",
        auth: false,
        body: { email, otp_code: otp },
      });
      setAuth(tokens);
      toast.success(`Welcome to JanMitra AI, ${tokens.user.name}!`);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("common.error"));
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
            {step === "form" ? (
              <>
                <h1 className="text-2xl font-bold">{t("auth.registerTitle")}</h1>
                <p className="mt-1 text-sm text-foreground-muted">{t("auth.registerSubtitle")}</p>
                <form onSubmit={register} className="mt-6 space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="name">{t("auth.name")}</Label>
                    <Input id="name" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ravi Kumar" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="email">{t("auth.email")}</Label>
                    <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="phone">{t("auth.phone")}</Label>
                    <Input id="phone" required minLength={10} maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+919876543210" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="password">{t("auth.password")}</Label>
                    <Input id="password" type="password" required minLength={6} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="language">{t("auth.preferredLanguage")}</Label>
                    <Select id="language" value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value)}>
                      {LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                  {error && (
                    <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive" role="alert">
                      {error}
                    </p>
                  )}
                  <Button type="submit" variant="accent" className="w-full" loading={loading}>
                    {t("auth.registerButton")}
                  </Button>
                </form>
                <p className="mt-6 text-center text-sm text-foreground-muted">
                  {t("auth.hasAccount")}{" "}
                  <Link href="/login" className="font-semibold text-primary hover:underline">
                    {t("nav.login")}
                  </Link>
                </p>
              </>
            ) : (
              <>
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-light/50 text-primary-deep">
                  <MailCheck className="h-6 w-6" aria-hidden />
                </span>
                <h1 className="mt-4 text-2xl font-bold">{t("auth.otpTitle")}</h1>
                <p className="mt-1 text-sm text-foreground-muted">{t("auth.otpSubtitle")}</p>
                <p className="mt-3 rounded-lg border border-yellow-soft bg-yellow-light/40 px-3 py-2 text-sm font-medium text-[#301e14]">
                  {t("auth.otpHint")}
                  {otpHint ? ` (${otpHint})` : ""}
                </p>
                <form onSubmit={verify} className="mt-6 space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="otp">OTP</Label>
                    <Input
                      ref={otpRef}
                      id="otp"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={6}
                      required
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                      className="text-center text-2xl font-bold tracking-[0.5em]"
                      placeholder="••••••"
                    />
                  </div>
                  {error && (
                    <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive" role="alert">
                      {error}
                    </p>
                  )}
                  <Button type="submit" variant="accent" className="w-full" loading={loading}>
                    {t("auth.otpButton")}
                  </Button>
                  <button
                    type="button"
                    onClick={() => setStep("form")}
                    className="w-full text-center text-sm text-foreground-muted hover:text-foreground"
                  >
                    ← {t("common.cancel")}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
