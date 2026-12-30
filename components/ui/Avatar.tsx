import { cx } from "./cx";

/** The first letter of a name, beside the name itself. */
export function Avatar({ name, className }: { name: string; className?: string }) {
  return <span aria-hidden className={cx("grid size-10 shrink-0 place-items-center rounded-full bg-gold-soft font-display text-base font-semibold text-gold-ink", className)}>{[...name.trim()][0] ?? "؟"}</span>;
}
