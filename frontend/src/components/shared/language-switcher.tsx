"use client";

import { Globe } from "lucide-react";

import { LANGUAGES } from "@/lib/i18n";
import { useUiStore } from "@/store/ui";
import { cn } from "@/lib/utils";

export function LanguageSwitcher({ className }: { className?: string }) {
  const language = useUiStore((s) => s.language);
  const setLanguage = useUiStore((s) => s.setLanguage);

  return (
    <div className={cn("relative flex items-center", className)}>
      <Globe
        className="pointer-events-none absolute left-2.5 h-4 w-4 text-foreground-muted"
        aria-hidden
      />
      <select
        value={language}
        onChange={(e) => setLanguage(e.target.value)}
        className="h-9 appearance-none rounded-[10px] border border-border bg-surface pl-8 pr-3 text-sm font-medium text-foreground"
        aria-label="Select language"
      >
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.label}
          </option>
        ))}
      </select>
    </div>
  );
}
