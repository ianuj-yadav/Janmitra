import Link from "next/link";
import { Sparkles } from "lucide-react";

import { cn } from "@/lib/utils";

export function Logo({
  className,
  compact = false,
  light = false,
}: {
  className?: string;
  compact?: boolean;
  light?: boolean;
}) {
  return (
    <Link href="/" className={cn("flex items-center gap-2", className)} aria-label="JanMitra AI home">
      <span
        className={cn(
          "flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-[#faf9f7] shadow-card",
          light && "bg-primary-light text-primary-dark"
        )}
      >
        <Sparkles className="h-5 w-5" aria-hidden />
      </span>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span
            className={cn(
              "text-base font-bold tracking-tight text-foreground",
              light && "text-[#f6f6f6]"
            )}
          >
            JanMitra <span className="text-primary">AI</span>
          </span>
          <span
            className={cn(
              "text-[10px] font-medium text-foreground-muted",
              light && "text-[#c4af93]"
            )}
          >
            जन + मित्र · Government Services
          </span>
        </span>
      )}
    </Link>
  );
}
