"use client";

import { use, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Download,
  FileCheck2,
  FileSignature,
  Printer,
  RefreshCw,
  Send,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api";
import { useLang } from "@/hooks/use-lang";
import { toast } from "@/store/toast";
import { cn } from "@/lib/utils";
import type {
  FormAnswerValue,
  FormAnswersResponse,
  FormApplication,
  FormQuestion,
  FormStartResponse,
  FormSubmitResponse,
} from "@/types";

type Phase = "loading" | "questions" | "submitting" | "review" | "error";

function isAnswered(question: FormQuestion, answers: Record<string, FormAnswerValue>): boolean {
  const value = answers[question.id];
  if (question.type === "checkbox") return value === true;
  return value !== undefined && String(value).trim() !== "";
}

function prettyKey(key: string): string {
  return key
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/* Styled toggle for checkbox questions */
function AnswerToggle({
  id,
  checked,
  onChange,
  labels,
}: {
  id: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  labels: { yes: string; no: string };
}) {
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        role="switch"
        id={id}
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-7 w-12 shrink-0 rounded-full transition-colors duration-150",
          checked ? "bg-primary" : "border border-border bg-surface-alt"
        )}
      >
        <span
          className={cn(
            "absolute top-1 h-5 w-5 rounded-full bg-white shadow-card transition-all duration-150",
            checked ? "left-6" : "left-1"
          )}
        />
      </button>
      <span className="text-sm font-medium text-foreground" aria-hidden>
        {checked ? labels.yes : labels.no}
      </span>
    </div>
  );
}

export default function FormWizardPage({
  params,
}: {
  params: Promise<{ schemeId: string }>;
}) {
  const { schemeId } = use(params);
  const { t } = useLang();

  const [phase, setPhase] = useState<Phase>("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formId, setFormId] = useState<string | null>(null);
  const [schemeName, setSchemeName] = useState<string>("");
  const [questions, setQuestions] = useState<FormQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, FormAnswerValue>>({});
  const [step, setStep] = useState(0);
  const [application, setApplication] = useState<FormApplication | null>(null);

  const startForm = useCallback(async () => {
    setPhase("loading");
    setLoadError(null);
    try {
      const res = await api<FormStartResponse>(`/ai/forms/${schemeId}/start`, {
        method: "POST",
        body: {},
      });
      setFormId(res.form_id);
      setSchemeName(res.scheme_name ?? "");
      setQuestions(Array.isArray(res.questions) ? res.questions : []);
      const pre: Record<string, FormAnswerValue> = {};
      for (const [key, value] of Object.entries(res.answered ?? {})) {
        if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
          pre[key] = value;
        }
      }
      setAnswers(pre);
      setStep(0);
      setApplication(null);
      setPhase("questions");
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : null);
      setPhase("error");
    }
  }, [schemeId]);

  useEffect(() => {
    void startForm();
  }, [startForm]);

  const submitAll = useCallback(async () => {
    if (!formId) return;
    setPhase("submitting");
    try {
      const res = await api<FormAnswersResponse>(`/ai/forms/${formId}/answers`, {
        method: "POST",
        body: { answers },
      });
      if (res.complete === false) {
        toast.warning(t("forms.incomplete"));
        setPhase("questions");
        return;
      }
      const sub = await api<FormSubmitResponse>(`/ai/forms/${formId}/submit`, {
        method: "POST",
        body: {},
      });
      setApplication(sub.application ?? null);
      setPhase("review");
      toast.success(t("forms.done"));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("forms.errorSubmit"));
      setPhase("questions");
    }
  }, [answers, formId, t]);

  const downloadLetter = useCallback(() => {
    const text = application?.generated_text;
    if (!text) return;
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const slug = (schemeName || "janmitra")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    a.href = url;
    a.download = `${slug}-application.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, [application, schemeName]);

  const stepLabel = useMemo(
    () =>
      t("forms.stepOf")
        .replace("{current}", String(Math.min(step + 1, questions.length)))
        .replace("{total}", String(questions.length)),
    [questions.length, step, t]
  );
  const progress = questions.length > 0 ? Math.round((step / questions.length) * 100) : 0;
  const question = questions[step];
  const answeredCount = questions.filter((q) => isAnswered(q, answers)).length;

  /* ------------------------------ render ------------------------------ */

  if (phase === "loading") {
    return (
      <div className="mx-auto max-w-2xl space-y-4 p-4 sm:p-6">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-2 w-full" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className="mx-auto max-w-2xl p-4 sm:p-6">
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <ClipboardList className="h-8 w-8 text-destructive" aria-hidden />
            <p className="text-sm text-foreground-muted">{loadError ?? t("forms.errorLoad")}</p>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => void startForm()}>
                <RefreshCw className="h-4 w-4" aria-hidden />
                {t("common.retry")}
              </Button>
              <Link href="/forms">
                <Button variant="outline" size="sm">
                  <ArrowLeft className="h-4 w-4" aria-hidden />
                  {t("forms.title")}
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (phase === "review") {
    const applicantEntries = Object.entries(application?.applicant ?? {});
    const documents = application?.documents ?? [];
    return (
      <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
        <div className="text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary-light/40 text-primary-deep dark:bg-primary/20 dark:text-primary-light">
            <CheckCircle2 className="h-8 w-8" aria-hidden />
          </span>
          <h1 className="mt-3 text-2xl font-bold sm:text-3xl">{t("forms.reviewTitle")}</h1>
          <p className="mx-auto mt-1 max-w-xl text-sm text-foreground-muted">
            {t("forms.reviewSubtitle")}
          </p>
        </div>

        {/* action row */}
        <div className="flex flex-wrap justify-center gap-2 print:hidden">
          <Button variant="accent" onClick={downloadLetter}>
            <Download className="h-4 w-4" aria-hidden />
            {t("forms.download")}
          </Button>
          <Button variant="primary" onClick={() => window.print()}>
            <Printer className="h-4 w-4" aria-hidden />
            {t("forms.print")}
          </Button>
          <Link href="/forms">
            <Button variant="outline">
              <ClipboardList className="h-4 w-4" aria-hidden />
              {t("forms.newApplication")}
            </Button>
          </Link>
        </div>

        {/* the formal application letter */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileSignature className="h-5 w-5 text-primary" aria-hidden />
              {t("forms.applicationLetter")}
              {application?.status && <Badge variant="primary">{application.status}</Badge>}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="whitespace-pre-wrap rounded-xl border border-border bg-cream-100 p-6 font-serif text-[15px] leading-relaxed text-foreground shadow-none print:border-0 print:bg-white print:font-sans dark:bg-ink-700">
              {application?.generated_text || "—"}
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-6 md:grid-cols-2">
          {/* applicant field table */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("forms.applicantDetails")}</CardTitle>
            </CardHeader>
            <CardContent>
              {applicantEntries.length > 0 ? (
                <table className="w-full text-sm">
                  <caption className="sr-only">{t("forms.applicantDetails")}</caption>
                  <tbody>
                    {applicantEntries.map(([key, value]) => (
                      <tr key={key} className="border-b border-border last:border-0">
                        <th scope="row" className="w-2/5 py-2 pr-3 text-left font-medium text-foreground-muted">
                          {prettyKey(key)}
                        </th>
                        <td className="py-2">{String(value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="text-sm text-foreground-muted">—</p>
              )}
            </CardContent>
          </Card>

          {/* document checklist */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("forms.documentChecklist")}</CardTitle>
            </CardHeader>
            <CardContent>
              {documents.length > 0 ? (
                <ul className="space-y-2.5">
                  {documents.map((doc) => (
                    <li key={doc} className="flex items-start gap-2 text-sm">
                      <FileCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                      <span>{doc.replace(/_/g, " ")}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-foreground-muted">—</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  /* --------------------------- questions wizard --------------------------- */

  const isLast = step === questions.length - 1;
  const nextDisabled = question ? question.required && !isAnswered(question, answers) : true;
  const submitting = phase === "submitting";

  return (
    <div className="mx-auto max-w-2xl space-y-5 p-4 sm:p-6">
      <Link
        href="/forms"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground-muted hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        {t("forms.title")}
      </Link>

      <div>
        <h1 className="flex flex-wrap items-center gap-2 text-xl font-bold sm:text-2xl">
          <FileSignature className="h-6 w-6 text-primary" aria-hidden />
          {schemeName || t("forms.title")}
        </h1>
        <p className="mt-1 text-sm text-foreground-muted">
          {answeredCount}/{questions.length} {t("forms.questionLabel")}
        </p>
      </div>

      {/* progress bar */}
      <div>
        <div
          className="h-2 w-full overflow-hidden rounded-full bg-surface-alt"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={questions.length}
          aria-valuenow={Math.min(step + 1, questions.length)}
          aria-valuetext={stepLabel}
        >
          <div
            className="h-2 rounded-full bg-primary transition-all duration-300"
            style={{ width: `${Math.max(progress, 4)}%` }}
          />
        </div>
        <p className="mt-1.5 text-xs font-medium text-foreground-muted">{stepLabel}</p>
      </div>

      {/* current question */}
      {question && (
        <Card key={question.id} className="animate-fade-in">
          <CardContent className="space-y-4 p-6">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Label htmlFor={`q-${question.id}`} className="text-base leading-snug">
                  {question.label}
                </Label>
                <Badge variant={question.required ? "primary" : "default"}>
                  {question.required ? t("forms.required") : t("forms.optional")}
                </Badge>
              </div>
              {question.help && (
                <p id={`q-${question.id}-help`} className="text-sm text-foreground-muted">
                  {question.help}
                </p>
              )}
            </div>

            {question.type === "text" && (
              <Input
                id={`q-${question.id}`}
                value={typeof answers[question.id] === "string" ? (answers[question.id] as string) : ""}
                onChange={(e) =>
                  setAnswers((prev) => ({ ...prev, [question.id]: e.target.value }))
                }
                aria-describedby={question.help ? `q-${question.id}-help` : undefined}
                autoComplete="off"
              />
            )}

            {question.type === "number" && (
              <Input
                id={`q-${question.id}`}
                type="number"
                inputMode="numeric"
                value={
                  answers[question.id] !== undefined && answers[question.id] !== ""
                    ? String(answers[question.id])
                    : ""
                }
                onChange={(e) =>
                  setAnswers((prev) => ({
                    ...prev,
                    [question.id]: e.target.value === "" ? "" : Number(e.target.value),
                  }))
                }
                aria-describedby={question.help ? `q-${question.id}-help` : undefined}
              />
            )}

            {question.type === "select" && (
              <Select
                id={`q-${question.id}`}
                value={typeof answers[question.id] === "string" ? (answers[question.id] as string) : ""}
                onChange={(e) =>
                  setAnswers((prev) => ({ ...prev, [question.id]: e.target.value }))
                }
                aria-describedby={question.help ? `q-${question.id}-help` : undefined}
              >
                <option value="">{t("forms.selectPlaceholder")}</option>
                {(question.options ?? []).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </Select>
            )}

            {question.type === "checkbox" && (
              <AnswerToggle
                id={`q-${question.id}`}
                checked={answers[question.id] === true}
                onChange={(v) => setAnswers((prev) => ({ ...prev, [question.id]: v }))}
                labels={{ yes: t("forms.yes"), no: t("forms.no") }}
              />
            )}
          </CardContent>
        </Card>
      )}

      {/* navigation */}
      <div className="flex items-center justify-between">
        <Button
          variant="outline"
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          disabled={step === 0 || submitting}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          {t("forms.back")}
        </Button>
        {isLast ? (
          <Button
            variant="accent"
            onClick={() => void submitAll()}
            disabled={nextDisabled || submitting}
            loading={submitting}
          >
            {submitting ? t("forms.submitting") : t("forms.submit")}
            {!submitting && <Send className="h-4 w-4" aria-hidden />}
          </Button>
        ) : (
          <Button
            variant="primary"
            onClick={() => setStep((s) => Math.min(questions.length - 1, s + 1))}
            disabled={nextDisabled || submitting}
          >
            {t("forms.next")}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Button>
        )}
      </div>
    </div>
  );
}
