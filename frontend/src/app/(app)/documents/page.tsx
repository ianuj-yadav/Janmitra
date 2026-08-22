"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BadgeIndianRupee,
  CheckCircle2,
  FileText,
  FileUp,
  IdCard,
  Landmark,
  Loader2,
  ScrollText,
  Trash2,
  UploadCloud,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { cn, formatDateTime } from "@/lib/utils";
import { useLang } from "@/hooks/use-lang";
import { toast } from "@/store/toast";
import type { DocType, UserDocument } from "@/types";

const DOC_TYPES: { value: DocType; label: string; icon: React.ComponentType<{ className?: string }>; hint: string }[] = [
  { value: "aadhaar", label: "Aadhaar Card", icon: IdCard, hint: "Name, DOB, gender, last 4 digits" },
  { value: "pan", label: "PAN Card", icon: BadgeIndianRupee, hint: "Name, PAN number" },
  { value: "income_certificate", label: "Income Certificate", icon: ScrollText, hint: "Annual income, issuing authority" },
  { value: "caste_certificate", label: "Caste Certificate", icon: FileText, hint: "Category, issuing authority" },
  { value: "land_record", label: "Land Record", icon: Landmark, hint: "Khasra, plot, area" },
];

type UploadStage = "idle" | "uploading" | "processing" | "extracted" | "failed";

function statusVariant(status: string) {
  switch (status) {
    case "completed":
      return "success" as const;
    case "processing":
    case "pending":
      return "warning" as const;
    case "failed":
      return "destructive" as const;
    default:
      return "default" as const;
  }
}

export default function DocumentsPage() {
  const { t } = useLang();
  const queryClient = useQueryClient();
  const [docType, setDocType] = useState<DocType>("aadhaar");
  const [stage, setStage] = useState<UploadStage>("idle");
  const [uploaded, setUploaded] = useState<UserDocument | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const { data: documents, isLoading } = useQuery({
    queryKey: ["documents"],
    queryFn: () => api<{ items: UserDocument[]; total: number }>("/documents"),
  });

  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  const startPolling = useCallback(
    (docId: string) => {
      if (pollRef.current) clearInterval(pollRef.current);
      pollRef.current = setInterval(async () => {
        try {
          const res = await api<UserDocument>(`/documents/${docId}`);
          setUploaded(res);
          if (res.status === "completed") {
            setStage("extracted");
            if (pollRef.current) clearInterval(pollRef.current);
            void queryClient.invalidateQueries({ queryKey: ["documents"] });
            toast.success("Document processed — fields extracted");
          } else if (res.status === "failed") {
            setStage("failed");
            if (pollRef.current) clearInterval(pollRef.current);
            toast.error("OCR failed for this document");
          }
        } catch {
          if (pollRef.current) clearInterval(pollRef.current);
          setStage("failed");
        }
      }, 2500);
    },
    [queryClient]
  );

  const upload = useCallback(
    async (file: File) => {
      if (file.size > 10 * 1024 * 1024) {
        toast.error("File too large (max 10 MB)");
        return;
      }
      setStage("uploading");
      setUploaded(null);
      const formData = new FormData();
      formData.append("file", file);
      formData.append("doc_type", docType);
      try {
        const res = await api<UserDocument>("/documents/upload", {
          method: "POST",
          formData,
        });
        setUploaded(res);
        if (res.status === "completed") {
          setStage("extracted");
          void queryClient.invalidateQueries({ queryKey: ["documents"] });
          toast.success("Document processed — fields extracted");
        } else {
          setStage("processing");
          startPolling(res.id);
        }
      } catch (err) {
        setStage("failed");
        toast.error(err instanceof Error ? err.message : t("common.error"));
      }
    },
    [docType, queryClient, startPolling, t]
  );

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api(`/documents/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Document deleted");
      void queryClient.invalidateQueries({ queryKey: ["documents"] });
    },
    onError: () => toast.error(t("common.error")),
  });

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void upload(file);
  };

  const stageSteps: { key: UploadStage; label: string }[] = [
    { key: "uploading", label: t("documents.uploading") },
    { key: "processing", label: t("documents.processing") },
    { key: "extracted", label: t("documents.extracted") },
  ];
  const stageIndex = stageSteps.findIndex((s) => s.key === stage);

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">{t("documents.title")}</h1>
        <p className="mt-1 text-sm text-foreground-muted">{t("documents.subtitle")}</p>
      </div>

      {/* doc type selector */}
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {DOC_TYPES.map((d) => (
          <button
            key={d.value}
            onClick={() => setDocType(d.value)}
            aria-pressed={docType === d.value}
            className={cn(
              "flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-colors",
              docType === d.value
                ? "border-primary bg-primary-light/25 dark:bg-primary/15"
                : "border-border bg-surface hover:border-primary"
            )}
          >
            <span
              className={cn(
                "flex h-10 w-10 items-center justify-center rounded-lg",
                docType === d.value ? "bg-primary text-[#faf9f7]" : "bg-surface-alt text-foreground-muted"
              )}
            >
              <d.icon className="h-5 w-5" aria-hidden />
            </span>
            <span className="text-sm font-semibold">{d.label}</span>
            <span className="text-xs text-foreground-muted">{d.hint}</span>
          </button>
        ))}
      </div>

      {/* dropzone */}
      <Card>
        <CardContent className="p-6">
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => e.key === "Enter" && fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={onDrop}
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors",
              dragActive ? "border-primary bg-primary-light/20" : "border-grey-soft bg-surface-alt/50 hover:border-primary"
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,application/pdf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void upload(file);
                e.target.value = "";
              }}
            />
            <UploadCloud className="h-10 w-10 text-primary" aria-hidden />
            <p className="text-sm font-medium">{t("documents.dropHere")}</p>
            <p className="text-xs text-foreground-muted">{t("documents.hint")}</p>
            <Button variant="accent" size="sm" className="mt-2">
              <FileUp className="h-4 w-4" aria-hidden />
              {t("documents.upload")}
            </Button>
          </div>

          {/* progression + extracted fields */}
          {stage !== "idle" && uploaded && (
            <div className="mt-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">{uploaded.file_name}</p>
                <Badge variant={statusVariant(uploaded.status)}>{uploaded.status}</Badge>
              </div>
              {stage !== "failed" && (
                <ol className="flex items-center gap-2">
                  {stageSteps.map((s, i) => (
                    <li key={s.key} className="flex flex-1 items-center gap-2">
                      <span
                        className={cn(
                          "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                          i < stageIndex && "bg-primary text-[#faf9f7]",
                          i === stageIndex && "bg-accent text-[#161616]",
                          i > stageIndex && "bg-surface-alt text-grey-deep"
                        )}
                      >
                        {i < stageIndex ? (
                          <CheckCircle2 className="h-4 w-4" aria-hidden />
                        ) : i === stageIndex && stage === "processing" ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                        ) : (
                          i + 1
                        )}
                      </span>
                      <span className={cn("text-xs", i <= stageIndex ? "font-medium text-foreground" : "text-foreground-muted")}>
                        {s.label}
                      </span>
                      {i < stageSteps.length - 1 && <span className="h-px flex-1 bg-border" aria-hidden />}
                    </li>
                  ))}
                </ol>
              )}
              {Object.keys(uploaded.fields ?? {}).length > 0 && (
                <div className="overflow-hidden rounded-xl border border-border">
                  <table className="w-full text-sm">
                    <caption className="sr-only">{t("documents.extracted")}</caption>
                    <thead>
                      <tr className="border-b border-border bg-surface-alt text-left">
                        <th scope="col" className="px-4 py-2.5 font-semibold">Field</th>
                        <th scope="col" className="px-4 py-2.5 font-semibold">Value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(uploaded.fields).map(([key, value]) => (
                        <tr key={key} className="border-b border-border last:border-0">
                          <td className="px-4 py-2.5 font-medium capitalize text-foreground-muted">
                            {key.replace(/_/g, " ")}
                          </td>
                          <td className="px-4 py-2.5">{String(value)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {uploaded.confidence != null && (
                    <p className="bg-surface-alt px-4 py-2 text-xs text-foreground-muted">
                      OCR confidence: {Math.round(uploaded.confidence * 100)}%
                      {uploaded.engine ? ` · engine: ${uploaded.engine}` : ""}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* document list */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {t("documents.myDocs")} ({documents?.total ?? 0})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">
              {[...Array(3)].map((_, i) => (
                <Skeleton key={i} className="h-14" />
              ))}
            </div>
          ) : (documents?.items ?? []).length === 0 ? (
            <p className="py-6 text-center text-sm text-foreground-muted">
              No documents uploaded yet.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {(documents?.items ?? []).map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-3 py-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-alt text-foreground-muted">
                    <FileText className="h-5 w-5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{d.file_name}</p>
                    <p className="text-xs text-foreground-muted">
                      {d.doc_type.replace(/_/g, " ")} · {formatDateTime(d.uploaded_at)}
                    </p>
                  </div>
                  <Badge variant={statusVariant(d.status)}>{d.status}</Badge>
                  <button
                    onClick={() => deleteMutation.mutate(d.id)}
                    className="rounded-lg p-2 text-foreground-muted hover:bg-destructive/10 hover:text-destructive"
                    aria-label={`Delete ${d.file_name}`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
