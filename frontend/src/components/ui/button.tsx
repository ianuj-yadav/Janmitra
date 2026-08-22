"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

type Variant =
  | "primary"
  | "accent"
  | "secondary"
  | "destructive"
  | "ghost"
  | "outline";
type Size = "sm" | "md" | "lg" | "icon";

const variants: Record<Variant, string> = {
  primary:
    "bg-primary text-[#faf9f7] hover:bg-primary-deep active:bg-primary-dark shadow-card",
  accent:
    "bg-accent text-[#161616] hover:bg-accent-hover active:bg-accent-pressed shadow-card font-semibold",
  secondary:
    "bg-surface-alt text-primary-dark border border-border hover:border-primary dark:text-[#f6f6f6]",
  destructive: "bg-destructive text-[#f6f6f6] hover:bg-destructive-hover",
  ghost:
    "bg-transparent text-info-navy hover:bg-surface-alt dark:text-lightblue-soft",
  outline:
    "border border-border bg-transparent text-foreground hover:bg-surface-alt hover:border-border-strong",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-sm",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-6 text-base",
  icon: "h-10 w-10",
};

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", loading, children, disabled, ...props }, ref) => (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-[10px] font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </button>
  )
);
Button.displayName = "Button";
