"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import {
  BadgeCheck,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  FileWarning,
  GraduationCap,
  Target,
  Tractor,
  XCircle,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { api } from "@/lib/api";
import {
  CATEGORIES,
  EDUCATION_LEVELS,
  GENDERS,
  INDIAN_STATES,
  OCCUPATIONS,
  cn,
  normalizeScore,
} from "@/lib/utils";
import { useLang } from "@/hooks/use-lang";
import { useAuthStore } from "@/store/auth";
import { toast } from "@/store/toast";
import type { EligibilityResponse, UserProfile } from "@/types";

interface FormState {
  age: string;
  gender: string;
  annual_income: string;
  occupation: string;
  state: string;
  category: string;
  education: string;
  disability: boolean;
  disability_percent: string;
  is_farmer: boolean;
  is_student: boolean;
}

function ToggleChip({
  active,
  onClick,
  icon: Icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon?: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors",
        active
          ? "border-primary bg-primary-light/40 text-primary-dark dark:bg-primary/25 dark:text-primary-light"
          : "border-border bg-surface text-foreground-muted hover:border-primary"
      )}
    >
      {Icon && <Icon className="h-4 w-4" aria-hidden />}
      {children}
    </button>
  );
}

export default function EligibilityPage() {
  const { t } = useLang();
  const user = useAuthStore((s) => s.user);
  const profile = user?.profile;

  const [form, setForm] = useState<FormState>({
    age: profile?.age ? String(profile.age) : "",
    gender: profile?.gender ?? "",
    annual_income: profile?.annual_income ? String(profile.annual_income) : "",
    occupation: profile?.occupation ?? "",
    state: profile?.state ?? "",
    category: profile?.category ?? "",
    education: profile?.education ?? "",
    disability: Boolean(profile?.disability),
    disability_percent:
      profile?.disability_percent != null ? String(profile.disability_percent) : "",
    is_farmer: Boolean(profile?.is_farmer),
    is_student: Boolean(profile?.is_student),
  });
  const [showNotEligible, setShowNotEligible] = useState(false);

  const set = (key: keyof FormState, value: string | boolean) =>
    setForm((f) => ({ ...f, [key]: value }));

  const mutation = useMutation({
    mutationFn: async () => {
      const payload: UserProfile = {
        age: form.age ? Number(form.age) : null,
        gender: form.gender || null,
        annual_income: form.annual_income ? Number(form.annual_income) : null,
        occupation: form.occupation || null,
        state: form.state || null,
        category: form.category || null,
        education: form.education || null,
        disability: form.disability,
        disability_percent:
          form.disability && form.disability_percent ? Number(form.disability_percent) : null,
        is_farmer: form.is_farmer,
        is_student: form.is_student,
      };
      return api<EligibilityResponse>("/ai/eligibility", {
        method: "POST",
        body: { profile: payload },
      });
    },
    onError: () => toast.error(t("common.error")),
  });

  const eligibleResults = mutation.data?.results.filter((r) => r.eligible) ?? [];
  const notEligibleResults = mutation.data?.results.filter((r) => !r.eligible) ?? [];

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold sm:text-3xl">{t("eligibility.title")}</h1>
        <p className="mt-1 text-sm text-foreground-muted">{t("eligibility.subtitle")}</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        {/* form */}
        <Card className="h-fit lg:sticky lg:top-20">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Target className="h-5 w-5 text-primary" aria-hidden />
              {t("profile.eligibilityInfo")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="age">Age</Label>
                <Input id="age" type="number" min={0} max={120} value={form.age} onChange={(e) => set("age", e.target.value)} placeholder="35" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="gender">Gender</Label>
                <Select id="gender" value={form.gender} onChange={(e) => set("gender", e.target.value)}>
                  <option value="">—</option>
                  {GENDERS.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="income">Annual income (₹)</Label>
              <Input id="income" type="number" min={0} value={form.annual_income} onChange={(e) => set("annual_income", e.target.value)} placeholder="120000" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="state">State</Label>
              <Select id="state" value={form.state} onChange={(e) => set("state", e.target.value)}>
                <option value="">—</option>
                {INDIAN_STATES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="category">Category</Label>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map((c) => (
                  <ToggleChip key={c} active={form.category === c} onClick={() => set("category", form.category === c ? "" : c)}>
                    {c}
                  </ToggleChip>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="occupation">Occupation</Label>
              <Select id="occupation" value={form.occupation} onChange={(e) => set("occupation", e.target.value)}>
                <option value="">—</option>
                {OCCUPATIONS.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="education">Education</Label>
              <Select id="education" value={form.education} onChange={(e) => set("education", e.target.value)}>
                <option value="">—</option>
                {EDUCATION_LEVELS.map((e) => (
                  <option key={e} value={e}>{e}</option>
                ))}
              </Select>
            </div>
            <div className="flex flex-wrap gap-2">
              <ToggleChip icon={Tractor} active={form.is_farmer} onClick={() => set("is_farmer", !form.is_farmer)}>
                Farmer
              </ToggleChip>
              <ToggleChip icon={GraduationCap} active={form.is_student} onClick={() => set("is_student", !form.is_student)}>
                Student
              </ToggleChip>
              <ToggleChip active={form.disability} onClick={() => set("disability", !form.disability)}>
                Disability
              </ToggleChip>
            </div>
            {form.disability && (
              <div className="space-y-1.5">
                <Label htmlFor="disability_percent">Disability (%)</Label>
                <Input id="disability_percent" type="number" min={0} max={100} value={form.disability_percent} onChange={(e) => set("disability_percent", e.target.value)} placeholder="40" />
              </div>
            )}
            <Button
              variant="accent"
              className="w-full"
              loading={mutation.isPending}
              onClick={() => mutation.mutate()}
            >
              <BadgeCheck className="h-4 w-4" aria-hidden />
              {mutation.isPending ? t("eligibility.checking") : t("eligibility.check")}
            </Button>
          </CardContent>
        </Card>

        {/* results */}
        <div className="space-y-4">
          {mutation.data && (
            <Card className="border-primary-light bg-primary-light/20">
              <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
                <p className="text-sm font-semibold text-primary-dark dark:text-primary-light">
                  {t("eligibility.results")}: {eligibleResults.length}/{mutation.data.schemes_evaluated}{" "}
                  schemes matched
                </p>
                <Badge variant="primary">{mutation.data.eligible_count} eligible</Badge>
              </CardContent>
            </Card>
          )}

          {!mutation.data && !mutation.isPending && (
            <Card>
              <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
                <Target className="h-10 w-10 text-primary" aria-hidden />
                <p className="max-w-sm text-sm text-foreground-muted">
                  {t("eligibility.subtitle")}
                </p>
              </CardContent>
            </Card>
          )}

          {eligibleResults.map((r) => (
            <Card key={r.scheme_id} className="border-l-4 border-l-primary">
              <CardContent className="space-y-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <Link href={`/schemes/${r.scheme_id}`} className="text-base font-semibold hover:text-primary">
                    {r.scheme_name}
                  </Link>
                  <span className="flex items-center gap-2">
                    <Badge variant="success">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                      {t("eligibility.eligible")}
                    </Badge>
                    <span className="text-sm font-bold text-primary-deep dark:text-primary-light">
                      {normalizeScore(r.match_score)}%
                    </span>
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-surface-alt" role="progressbar" aria-valuenow={normalizeScore(r.match_score)} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full rounded-full bg-primary" style={{ width: `${normalizeScore(r.match_score)}%` }} />
                </div>
                {r.reasons.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-foreground-muted">{t("eligibility.reasons")}</p>
                    <ul className="mt-1.5 space-y-1">
                      {r.reasons.map((reason) => (
                        <li key={reason} className="flex items-start gap-1.5 text-sm text-foreground-muted">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                          {reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {r.missing_documents.length > 0 && (
                  <div className="rounded-lg border border-yellow-soft bg-yellow-light/30 p-3">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-[#301e14]">
                      <FileWarning className="h-4 w-4" aria-hidden />
                      {t("eligibility.missingDocs")}
                    </p>
                    <ul className="mt-1 space-y-0.5">
                      {r.missing_documents.map((d) => (
                        <li key={d} className="text-sm text-[#301e14]">• {d}</li>
                      ))}
                    </ul>
                    <Link href="/documents" className="mt-1.5 inline-block text-xs font-semibold text-info-navy hover:underline dark:text-lightblue-soft">
                      {t("documents.upload")} →
                    </Link>
                  </div>
                )}
                {r.benefits && <p className="text-sm text-foreground-muted">{r.benefits}</p>}
                {r.apply_url && (
                  <a href={r.apply_url} target="_blank" rel="noopener noreferrer">
                    <Button variant="accent" size="sm">
                      {t("schemes.apply")} <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                    </Button>
                  </a>
                )}
              </CardContent>
            </Card>
          ))}

          {notEligibleResults.length > 0 && (
            <div>
              <button
                onClick={() => setShowNotEligible(!showNotEligible)}
                className="flex w-full items-center justify-between rounded-xl border border-border bg-surface px-4 py-3 text-sm font-medium text-foreground-muted hover:text-foreground"
                aria-expanded={showNotEligible}
              >
                {t("eligibility.showNotEligible")} ({notEligibleResults.length})
                <ChevronDown className={cn("h-4 w-4 transition-transform", showNotEligible && "rotate-180")} aria-hidden />
              </button>
              {showNotEligible && (
                <div className="mt-3 space-y-3">
                  {notEligibleResults.map((r) => (
                    <Card key={r.scheme_id} className="border-l-4 border-l-destructive opacity-80">
                      <CardContent className="space-y-2 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <Link href={`/schemes/${r.scheme_id}`} className="text-sm font-medium hover:text-primary">
                            {r.scheme_name}
                          </Link>
                          <Badge variant="destructive">
                            <XCircle className="h-3.5 w-3.5" aria-hidden />
                            {t("eligibility.notEligible")}
                          </Badge>
                        </div>
                        {r.reasons.length > 0 && (
                          <ul className="space-y-0.5">
                            {r.reasons.slice(0, 3).map((reason) => (
                              <li key={reason} className="text-xs text-foreground-muted">• {reason}</li>
                            ))}
                          </ul>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
