import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "./cx";

export interface Total { text: string; n: ReactNode; icon: LucideIcon; tone: string; href?: string }

/** Four numbers that sum up a screen. Each may lead to its list. */
export function Totals({ items }: { items: Total[] }) {
  const box = "keep flex h-full items-center gap-3 rounded-2xl bg-surface p-3 shadow-card sm:p-4 print:border print:border-line";
  return (
    <ul className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {items.map(({ text, n, icon: Icon, tone, href }) => {
        const body = (
          <>
            <span aria-hidden className={cx("hidden size-12 shrink-0 place-items-center rounded-xl sm:grid", tone)}><Icon size={22} /></span>
            <span className="min-w-0"><b className="block font-display text-3xl font-bold leading-tight"><bdi dir="ltr">{n}</bdi></b><span className="block text-sm leading-snug text-muted">{text}</span></span>
          </>
        );
        return <li key={text}>{href ? <Link href={href} className={cx(box, "transition-shadow hover:shadow-lift")}>{body}</Link> : <div className={box}>{body}</div>}</li>;
      })}
    </ul>
  );
}
