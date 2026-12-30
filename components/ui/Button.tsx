import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";

type Variant = "primary" | "gold" | "outline" | "quiet" | "danger";
const base =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-45";
const variants: Record<Variant, string> = {
  primary: "bg-brand text-white hover:bg-brand-deep",
  gold: "bg-gold text-brand-deep hover:bg-gold-soft",
  outline: "border border-field/70 bg-surface text-ink hover:bg-stone-soft",
  quiet: "text-indigo hover:bg-indigo-soft",
  danger: "text-madder hover:bg-madder-soft",
};

export function Button({ variant = "primary", className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type="button" {...rest} className={cx(base, variants[variant], className)} />;
}

export function LinkButton({ href, variant = "primary", className, children }: { href: string; variant?: Variant; className?: string; children: ReactNode }) {
  return <Link href={href} className={cx(base, variants[variant], className)}>{children}</Link>;
}

export function IconButton({ label, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button" aria-label={label} title={label} {...rest}
      className={cx("inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-muted transition-colors hover:bg-stone-soft hover:text-ink", className)}
    />
  );
}
