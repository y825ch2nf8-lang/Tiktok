import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Spinner } from "./feedback";

type Variant = "primary" | "secondary" | "quiet" | "danger";
type Size = "lg" | "md" | "sm";

const base =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-control font-semibold whitespace-nowrap transition-colors select-none disabled:opacity-55 aria-disabled:opacity-55";

const variants: Record<Variant, string> = {
  primary: "bg-teal-600 text-white hover:bg-teal-700 active:bg-teal-700",
  secondary:
    "bg-surface text-ink border border-line-strong hover:border-teal-500 hover:bg-teal-50 active:bg-teal-100",
  quiet: "text-teal-700 hover:bg-teal-50 active:bg-teal-100",
  danger: "bg-red-700 text-white hover:brightness-95 active:brightness-90",
};

const sizes: Record<Size, string> = {
  lg: "min-h-13 px-6 text-lg",
  md: "min-h-11 px-4.5 text-base",
  sm: "min-h-10 px-3.5 text-sm",
};

interface StyleProps {
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
}

export interface ButtonProps extends ComponentProps<"button">, StyleProps {
  busy?: boolean;
}

export function Button({
  variant = "primary",
  size = "md",
  icon,
  busy = false,
  disabled,
  className,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={cn(base, variants[variant], sizes[size], className)}
      {...props}
    >
      {busy ? <Spinner className="size-4.5" /> : icon}
      {children}
    </button>
  );
}

export function LinkButton({
  variant = "primary",
  size = "md",
  icon,
  className,
  children,
  ...props
}: ComponentProps<typeof Link> & StyleProps) {
  return (
    <Link className={cn(base, variants[variant], sizes[size], className)} {...props}>
      {icon}
      {children}
    </Link>
  );
}

/** Knopf nur mit Symbol. Der Name ist Pflicht, damit Vorlesehilfen ihn nennen können. */
export function IconButton({
  label,
  className,
  children,
  type = "button",
  ...props
}: Omit<ComponentProps<"button">, "aria-label"> & { label: string }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex size-11 shrink-0 items-center justify-center rounded-control text-ink-2 transition-colors hover:bg-teal-50 hover:text-teal-700 disabled:opacity-55",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
