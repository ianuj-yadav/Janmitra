import * as React from "react";

import { cn } from "@/lib/utils";

type Variant = "default" | "primary" | "accent" | "success" | "warning" | "destructive" | "info" | "ai" | "pink";

const variants: Record<Variant, string> = {
  default: "bg-surface-alt text-foreground-muted border border-border",
  primary: "bg-primary-light text-primary-dark border border-primary-light",
  accent: "bg-accent text-[#161616]",
  success: "bg-primary-light text-primary-dark",
  warning: "bg-yellow-light text-[#301e14]",
  destructive: "bg-destructive text-[#f6f6f6]",
  info: "bg-lightblue-light text-info-deep",
  ai: "bg-ai/10 text-ai-deep border border-ai/30",
  pink: "bg-pink-light text-pink-deep",
};

export function Badge({
  className,
  variant = "default",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { variant?: Variant }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium",
        variants[variant],
        className
      )}
      {...props}
    />
  );
}
