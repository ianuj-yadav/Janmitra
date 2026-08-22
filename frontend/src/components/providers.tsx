"use client";

import { useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";

import { useToastStore, type Toast } from "@/store/toast";
import { useAuthStore } from "@/store/auth";
import { useUiStore } from "@/store/ui";
import { cn } from "@/lib/utils";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function Toaster() {
  const { toasts, dismiss } = useToastStore();
  const icons: Record<Toast["variant"], React.ReactNode> = {
    info: <Info className="h-4 w-4 text-info-navy" aria-hidden />,
    success: <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden />,
    error: <XCircle className="h-4 w-4 text-destructive" aria-hidden />,
    warning: <AlertTriangle className="h-4 w-4 text-yellow-deep" aria-hidden />,
  };
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-4 z-[100] flex flex-col items-center gap-2 px-4 sm:bottom-auto sm:right-4 sm:left-auto sm:items-end"
      role="status"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cn(
            "pointer-events-auto flex w-full max-w-sm items-start gap-2 rounded-xl border px-4 py-3 text-sm shadow-pop backdrop-blur",
            t.variant === "success" && "border-primary-light bg-surface text-primary-dark",
            t.variant === "error" && "border-destructive bg-surface text-destructive",
            t.variant === "warning" && "border-yellow-soft bg-surface text-[#301e14]",
            t.variant === "info" && "border-border bg-surface text-foreground"
          )}
        >
          {icons[t.variant]}
          <span className="flex-1">{t.message}</span>
          <button
            onClick={() => dismiss(t.id)}
            className="text-foreground-muted hover:text-foreground"
            aria-label="Dismiss"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      ))}
    </div>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  // Rehydrate persisted zustand stores on the client (avoids SSR mismatches).
  useEffect(() => {
    void useAuthStore.persist.rehydrate();
    void useUiStore.persist.rehydrate();
    useAuthStore.getState().setHydrated(true);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
        {children}
        <Toaster />
      </ThemeProvider>
    </QueryClientProvider>
  );
}
