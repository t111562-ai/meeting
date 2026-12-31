"use client";

import type { InputHTMLAttributes, ReactNode } from "react";
import { useLang } from "@/lib/i18n";
import type { Label } from "@/lib/labels";
import type { Txt } from "@/lib/types";
import { cx } from "./cx";

const box = "w-full min-w-0 rounded-xl border border-field bg-surface px-3 text-base transition-colors hover:border-brand text-ink placeholder:text-muted disabled:border-line disabled:bg-ground disabled:text-muted";

export function Field({ label, error, children, className }: { label: string; error?: string | false; children: ReactNode; className?: string }) {
  return (
    <label className={cx("block min-w-0", className)}>
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      {children}
      {error && <span role="alert" className="mt-1 block text-sm text-madder">{error}</span>}
    </label>
  );
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={cx(box, "h-11", className)} />;
}

/** Single- or multi-line text that keeps sample translations until someone edits them. */
export function TextBox({ value, onChange, rows, className, ...rest }: {
  value: Txt; onChange: (v: string) => void; rows?: number; className?: string; placeholder?: string; disabled?: boolean; "aria-label"?: string; "aria-invalid"?: boolean;
}) {
  const { tv } = useLang();
  const shared = { ...rest, dir: "auto" as const, value: tv(value), onChange: (e: { target: { value: string } }) => onChange(e.target.value) };
  return rows ? <textarea {...shared} rows={rows} className={cx(box, "py-2", className)} /> : <input {...shared} className={cx(box, "h-11", className)} />;
}

export function Select({ value, onChange, options, className, ...rest }: {
  value: string; onChange: (v: string) => void; options: { value: string; text: string }[]; className?: string; "aria-label"?: string; "aria-invalid"?: boolean;
}) {
  return (
    <select {...rest} value={value} onChange={(e) => onChange(e.target.value)} className={cx(box, "h-11", className)}>
      {options.map((o) => <option key={o.value} value={o.value}>{o.text}</option>)}
    </select>
  );
}

export function useOptions() {
  const { t } = useLang();
  return (labels: Record<string, Label>) => Object.entries(labels).map(([value, l]) => ({ value, text: t(l.ar, l.en) }));
}

const active = {
  brand: "bg-brand text-white", madder: "bg-madder text-white", indigo: "bg-indigo text-white", saffron: "bg-saffron text-ink", palm: "bg-palm text-white", stone: "bg-stone text-white",
};
/** One choice out of a few, coloured by meaning. */
export function Choice<T extends string>({ name, value, onChange, labels, disabled }: { name: string; value: T | null; onChange: (v: T) => void; labels: Record<T, Label>; disabled?: (v: T) => boolean }) {
  const { t } = useLang();
  return (
    <div role="group" aria-label={name} className="flex flex-wrap gap-1.5">
      {(Object.entries(labels) as [T, Label][]).map(([key, l]) => (
        <button
          key={key} type="button" aria-pressed={value === key} disabled={value !== key && disabled?.(key)} onClick={() => { if (value !== key || !disabled?.(key)) onChange(key); }}
          className={cx("min-h-10 rounded-xl border px-3 text-sm font-semibold transition-colors disabled:opacity-45", value === key ? cx("border-transparent", active[l.tone]) : "border-field/70 bg-surface hover:bg-stone-soft")}
        >
          {t(l.ar, l.en)}
        </button>
      ))}
    </div>
  );
}
