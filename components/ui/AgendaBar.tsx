import { thread } from "@/lib/meeting";
import type { AgendaItem } from "@/lib/types";
import { cx } from "./cx";

/** The agenda as one bar: a segment per topic, as wide as the topic is long. */
export function AgendaBar({ agenda, className = "h-2" }: { agenda: Pick<AgendaItem, "id" | "minutes">[]; className?: string }) {
  return (
    <div aria-hidden className={cx("flex gap-1", className)}>
      {agenda.length ? agenda.map((a, i) => <span key={a.id} style={{ flexGrow: Math.max(a.minutes, 1), flexBasis: 0 }} className={cx("min-w-1.5 rounded-full", thread(i))} />) : <span className="flex-1 rounded-full bg-line" />}
    </div>
  );
}
