"use client";

import { Send, Sparkles, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from "react";
import { askAssistant } from "@/app/assistant-actions";
import { MAX_QUESTION, type Turn } from "@/lib/assistant";
import { useLang } from "@/lib/i18n";
import { problemText } from "@/lib/problems";
import { useData } from "@/lib/store";
import { Button, IconButton } from "../ui/Button";
import { cx } from "../ui/cx";

/* Where the person last left the button. Kept in the browser, not on the site. */
const KEY = "mahdar.assistant";
const watchers = new Set<() => void>();
const watch = (fn: () => void) => { watchers.add(fn); return () => { watchers.delete(fn); }; };
const saved = () => { try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; } };
function savePlace(x: number, y: number) {
  try { localStorage.setItem(KEY, `${Math.round(x)},${Math.round(y)}`); } catch { /* It returns to its corner next time. */ }
  watchers.forEach((fn) => fn());
}
const SIZE = 56;
const within = (v: number, max: number) => Math.min(Math.max(v, 8), Math.max(8, max - SIZE - 8));

/** A floating button, at the bottom left until it is dragged elsewhere, that opens a chat about the person's meetings. */
export function Assistant() {
  const { t, lang } = useLang();
  const path = usePathname();
  const data = useData();
  const place = useSyncExternalStore(watch, saved, () => "");
  const [moving, setMoving] = useState<{ x: number; y: number } | null>(null);
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const grip = useRef<{ dx: number; dy: number; x: number; y: number; moved: boolean } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) field.current?.focus(); }, [open]);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [turns, busy, open]);
  if (!data) return null;

  const kept = place.match(/^(\d+),(\d+)$/);
  const at = moving ?? (kept ? { x: Number(kept[1]), y: Number(kept[2]) } : null);
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    grip.current = { dx: e.clientX - r.left, dy: e.clientY - r.top, x: e.clientX, y: e.clientY, moved: false };
  };
  const spot = (e: PointerEvent, g: { dx: number; dy: number }) => ({ x: within(e.clientX - g.dx, document.documentElement.clientWidth), y: within(e.clientY - g.dy, window.innerHeight) });
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const g = grip.current;
    if (!g || (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 6)) return;
    g.moved = true;
    setMoving(spot(e, g));
  };
  const up = (e: PointerEvent<HTMLButtonElement>) => {
    const g = grip.current;
    if (g?.moved) { const p = spot(e, g); savePlace(p.x, p.y); }
    setMoving(null);
    // The click that follows a drag must not open the chat, so the grip is cleared after it.
    setTimeout(() => { grip.current = null; });
  };
  const close = () => { setOpen(false); button.current?.focus(); };

  const ask = async (question: string) => {
    const said = question.trim();
    if (!said || busy) return;
    const next: Turn[] = [...turns, { from: "me", text: said }];
    setTurns(next);
    setText("");
    setProblem("");
    setBusy(true);
    const r = await askAssistant(next, lang, path.match(/^\/meetings\/([0-9a-f-]{36})/)?.[1] ?? "").catch(() => ({ ok: false as const, problem: "failed" as const }));
    setBusy(false);
    if (r.ok) return setTurns([...next, { from: "assistant", text: r.text }]);
    setTurns(turns);
    setText(said);
    setProblem(r.problem === "busy" ? t("وصلت حد الأسئلة. حاول بعد عشر دقائق.", "You reached the question limit. Try again in ten minutes.") : t(problemText[r.problem].ar, problemText[r.problem].en));
  };
  const examples = [t("متى اجتماعي القادم وفي أي قاعة؟", "When is my next meeting, and in which room?"), t("ما التوصيات المسندة إليّ؟", "Which recommendations are assigned to me?"), t("ما محاور الاجتماع القادم؟", "What is on the next agenda?")];

  return (
    <div className="no-print">
      {!open && (
        <button
          ref={button} type="button" aria-label={t("المساعد الذكي", "Assistant")} title={t("المساعد الذكي. اسحبه لتغيير مكانه.", "Assistant. Drag to move it.")}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={() => { if (!grip.current?.moved) setOpen(true); }}
          style={at ? { left: `clamp(8px, ${at.x}px, calc(100vw - ${SIZE + 8}px))`, top: `clamp(8px, ${at.y}px, calc(100dvh - ${SIZE + 8}px))` } : undefined}
          className={cx("fixed z-30 grid size-14 touch-none place-items-center rounded-full bg-gold text-brand-deep shadow-lift ring-2 ring-surface transition-colors hover:bg-gold-soft", moving && "cursor-grabbing",
            !at && "bottom-[calc(5rem+env(safe-area-inset-bottom))] left-4 lg:bottom-6 lg:left-6 lg:ltr:left-[16.5rem]")}
        >
          <Sparkles size={26} aria-hidden />
        </button>
      )}
      {open && (
        <section
          role="dialog" aria-label={t("المساعد الذكي", "Assistant")} onKeyDown={(e) => { if (e.key === "Escape") close(); }}
          className="fixed inset-x-2 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 flex h-[min(34rem,calc(100dvh-6rem))] flex-col overflow-hidden rounded-2xl bg-surface shadow-lift ring-1 ring-line sm:right-auto sm:left-4 sm:w-96 lg:bottom-6 lg:left-6 lg:h-[min(34rem,calc(100dvh-3rem))] lg:ltr:left-[16.5rem]"
        >
          <header className="lattice on-dark flex items-center gap-3 bg-brand-deep px-4 py-2">
            <Sparkles size={20} aria-hidden className="shrink-0 text-accent" />
            <div className="min-w-0 flex-1"><h2 className="font-display font-semibold">{t("المساعد الذكي", "Assistant")}</h2><p className="text-xs text-muted">{t("يجيب من اجتماعاتك فقط", "Answers from your meetings only")}</p></div>
            <IconButton className="hover:bg-white/10 hover:text-white" label={t("إغلاق", "Close")} onClick={close}><X size={20} /></IconButton>
          </header>
          <div className="flex-1 overflow-y-auto p-4" aria-live="polite">
            {!turns.length && (
              <>
                <p className="mb-3">{t("اسألني عن موعد اجتماع أو قاعته أو محاوره أو توصياته.", "Ask me about a meeting's time, room, agenda or recommendations.")}</p>
                <div className="grid gap-2">{examples.map((x) => <Button key={x} variant="outline" className="justify-start text-start" onClick={() => void ask(x)}>{x}</Button>)}</div>
              </>
            )}
            <ol className="grid gap-3">
              {turns.map((x, i) => (
                <li key={i} dir="auto" className={cx("w-fit max-w-[88%] whitespace-pre-line break-words rounded-2xl px-3.5 py-2.5", x.from === "me" ? "bg-brand text-white" : "ms-auto bg-ground")}>
                  <span className="sr-only">{x.from === "me" ? t("أنت: ", "You: ") : t("المساعد: ", "Assistant: ")}</span>{x.text}
                </li>
              ))}
            </ol>
            {busy && <p role="status" className="mt-3 animate-pulse text-sm text-muted">{t("يبحث في اجتماعاتك…", "Looking through your meetings…")}</p>}
            {problem && <p role="alert" className="mt-3 text-sm text-madder">{problem}</p>}
            <div ref={end} />
          </div>
          <form className="flex items-end gap-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); void ask(text); }}>
            <textarea
              ref={field} rows={1} dir="auto" value={text} maxLength={MAX_QUESTION} aria-label={t("سؤالك", "Your question")} placeholder={t("اكتب سؤالك", "Type your question")}
              onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void ask(text); } }}
              className="max-h-28 min-h-11 min-w-0 flex-1 resize-none rounded-xl border border-field bg-surface px-3 py-2 text-base [field-sizing:content] placeholder:text-muted"
            />
            <Button type="submit" className="px-3" disabled={busy || !text.trim()} aria-label={t("إرسال", "Send")}><Send size={18} aria-hidden className="rtl:-scale-x-100" /></Button>
          </form>
        </section>
      )}
    </div>
  );
}
