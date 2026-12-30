import { Hexagon } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "./cx";

/** Titled block used on every screen. */
export function Panel({ title, note, action, children, className }: { title?: ReactNode; note?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("min-w-0 rounded-2xl bg-surface p-4 shadow-card sm:p-6", className)}>
      {(title || action) && (
        <header className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold sm:text-xl">{title}</h2>
            {note && <p className="text-sm text-muted">{note}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function PageTitle({ title, note, action }: { title: ReactNode; note?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display text-3xl font-bold sm:text-4xl">{title}</h1>
        {note && <p className="mt-1 max-w-[60ch] text-muted">{note}</p>}
      </div>
      {action}
    </header>
  );
}

export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-field/60 px-5 py-8 text-center text-muted">
      <Hexagon size={28} aria-hidden className="text-gold" />
      <p className="max-w-[50ch]">{children}</p>
      {action}
    </div>
  );
}
