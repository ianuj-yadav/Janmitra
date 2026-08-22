"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GraduationCap, Save, Tractor, User as UserIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { LANGUAGES } from "@/lib/i18n";
import {
  CATEGORIES,
  EDUCATION_LEVELS,
  GENDERS,
  INDIAN_STATES,
  OCCUPATIONS,
  cn,
} from "@/lib/utils";
import { useLang } from "@/hooks/use-lang";
import { useAuthStore } from "@/store/auth";
import { toast } from "@/store/toast";
import type { User } from "@/types";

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

export default function ProfilePage() {
  const { t } = useLang();
  const queryClient = useQueryClient();
  const setUser = useAuthStore((s) => s.setUser);

  const { data: me, isLoading } = useQuery({
    queryKey: ["me"],
    queryFn: () => api<User>("/users/me"),
  });

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState("en");
  const [profile, setProfile] = useState({
    age: "",
    gender: "",
    annual_income: "",
    occupation: "",
    state: "",
    category: "",
    education: "",
    disability: false,
    disability_percent: "",
    is_farmer: false,
    is_student: false,
  });
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (me && !initialized) {
      setName(me.name ?? "");
      setPhone(me.phone ?? "");
      setPreferredLanguage(me.preferred_language ?? "en");
      const p = me.profile ?? {};
      setProfile({
        age: p.age != null ? String(p.age) : "",
        gender: p.gender ?? "",
        annual_income: p.annual_income != null ? String(p.annual_income) : "",
        occupation: p.occupation ?? "",
        state: p.state ?? "",
        category: p.category ?? "",
        education: p.education ?? "",
        disability: Boolean(p.disability),
        disability_percent: p.disability_percent != null ? String(p.disability_percent) : "",
        is_farmer: Boolean(p.is_farmer),
        is_student: Boolean(p.is_student),
      });
      setInitialized(true);
    }
  }, [me, initialized]);

  const saveBasic = useMutation({
    mutationFn: () =>
      api<User>("/users/me", {
        method: "PATCH",
        body: {
          name,
          phone: phone || undefined,
          preferred_language: preferredLanguage,
        },
      }),
    onSuccess: (updated) => {
      setUser(updated);
      void queryClient.invalidateQueries({ queryKey: ["me"] });
      toast.success(t("profile.saved"));
    },
    onError: () => toast.error(t("common.error")),
  });

  const saveProfile = useMutation({
    mutationFn: () =>
      api<{ message: string; profile: User["profile"] }>("/users/me/profile", {
        method: "POST",
        body: {
          age: profile.age ? Number(profile.age) : null,
          gender: profile.gender || null,
          annual_income: profile.annual_income ? Number(profile.annual_income) : null,
          occupation: profile.occupation || null,
          state: profile.state || null,
          category: profile.category || null,
          education: profile.education || null,
          disability: profile.disability,
          disability_percent:
            profile.disability && profile.disability_percent ? Number(profile.disability_percent) : null,
          is_farmer: profile.is_farmer,
          is_student: profile.is_student,
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["me"] });
      toast.success(t("profile.saved"));
    },
    onError: () => toast.error(t("common.error")),
  });

  const setP = (key: keyof typeof profile, value: string | boolean) =>
    setProfile((p) => ({ ...p, [key]: value }));

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-4 sm:p-6">
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-64" />
        <Skeleton className="h-80" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">{t("profile.title")}</h1>
        <p className="mt-1 text-sm text-foreground-muted">{me?.email}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <UserIcon className="h-5 w-5 text-primary" aria-hidden />
            {t("profile.basicInfo")}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="name">{t("auth.name")}</Label>
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="phone">{t("auth.phone")}</Label>
            <Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lang">{t("auth.preferredLanguage")}</Label>
            <Select id="lang" value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value)}>
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>{t("auth.email")}</Label>
            <Input value={me?.email ?? ""} disabled />
          </div>
          <div className="sm:col-span-2">
            <Button onClick={() => saveBasic.mutate()} loading={saveBasic.isPending}>
              <Save className="h-4 w-4" aria-hidden />
              {t("profile.save")}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("profile.eligibilityInfo")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="p-age">Age</Label>
            <Input id="p-age" type="number" min={0} max={120} value={profile.age} onChange={(e) => setP("age", e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-gender">Gender</Label>
            <Select id="p-gender" value={profile.gender} onChange={(e) => setP("gender", e.target.value)}>
              <option value="">—</option>
              {GENDERS.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-income">Annual income (₹)</Label>
            <Input id="p-income" type="number" min={0} value={profile.annual_income} onChange={(e) => setP("annual_income", e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-occupation">Occupation</Label>
            <Select id="p-occupation" value={profile.occupation} onChange={(e) => setP("occupation", e.target.value)}>
              <option value="">—</option>
              {OCCUPATIONS.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-state">State</Label>
            <Select id="p-state" value={profile.state} onChange={(e) => setP("state", e.target.value)}>
              <option value="">—</option>
              {INDIAN_STATES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-education">Education</Label>
            <Select id="p-education" value={profile.education} onChange={(e) => setP("education", e.target.value)}>
              <option value="">—</option>
              {EDUCATION_LEVELS.map((e) => (
                <option key={e} value={e}>{e}</option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Category</Label>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((c) => (
                <ToggleChip key={c} active={profile.category === c} onClick={() => setP("category", profile.category === c ? "" : c)}>
                  {c}
                </ToggleChip>
              ))}
            </div>
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label>I am a…</Label>
            <div className="flex flex-wrap gap-2">
              <ToggleChip icon={Tractor} active={profile.is_farmer} onClick={() => setP("is_farmer", !profile.is_farmer)}>
                Farmer
              </ToggleChip>
              <ToggleChip icon={GraduationCap} active={profile.is_student} onClick={() => setP("is_student", !profile.is_student)}>
                Student
              </ToggleChip>
              <ToggleChip active={profile.disability} onClick={() => setP("disability", !profile.disability)}>
                Person with disability
              </ToggleChip>
            </div>
          </div>
          {profile.disability && (
            <div className="space-y-1.5">
              <Label htmlFor="p-disability">Disability (%)</Label>
              <Input id="p-disability" type="number" min={0} max={100} value={profile.disability_percent} onChange={(e) => setP("disability_percent", e.target.value)} />
            </div>
          )}
          <div className="sm:col-span-2">
            <Button onClick={() => saveProfile.mutate()} loading={saveProfile.isPending}>
              <Save className="h-4 w-4" aria-hidden />
              {t("profile.save")}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
