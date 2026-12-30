import { thread } from "@/lib/meeting";
import type { AgendaItem } from "@/lib/types";
import { cx } from "./cx";

/** The agenda as woven cloth: one band per topic, as wide as the topic is long. */
export function Weave({ agenda, className = "h-6", colour = thread }: { agenda: Pick<AgendaItem, "id" | "minutes">[]; className?: string; colour?: (i: number) => string }) {
  const items = agenda.length ? agenda : [{ id: "empty", minutes: 1 }];
  return (
    <div aria-hidden className={cx("flex gap-[3px] overflow-hidden border-y-[3px] border-ink bg-ink", className)}>
      {items.map((a, i) => (
        <div key={a.id} style={{ flexGrow: Math.max(a.minutes, 1), flexBasis: 0 }} className={cx("min-w-2", agenda.length ? colour(i) : "bg-stone")}>
          <div className={`motif motif-${i % 4} h-full`} />
        </div>
      ))}
    </div>
  );
}

const trim = [5, 2, 3, 2, 4, 2, 5].map((minutes, i) => ({ id: String(i), minutes }));
export const WeaveTrim = ({ className }: { className?: string }) => <Weave agenda={trim} className={className} colour={(i) => (i % 2 ? "bg-gold" : "bg-brand")} />;
