"use client";

import { useCallback } from "react";

import { translate } from "@/lib/i18n";
import { useUiStore } from "@/store/ui";

export function useLang() {
  const language = useUiStore((s) => s.language);
  const t = useCallback((key: string) => translate(language, key), [language]);
  return { lang: language, t };
}
