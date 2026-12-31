"use client";

import { useRef, useState, type PointerEvent } from "react";
import { useLang } from "@/lib/i18n";
import { viaLabels } from "@/lib/labels";
import type { Via } from "@/lib/types";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";

const W = 400;
const H = 160;

export function SignatureMark({ value, name, className = "h-12 w-28" }: { value: string | null; name: string; className?: string }) {
  const { t } = useLang();
  if (!value) return null;
  if (value === "paper") return <span className="text-sm font-semibold text-indigo">{t("موقّع ورقياً", "Signed on paper")}</span>;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t(`توقيع ${name}`, `Signature of ${name}`)} className={className}>
      <path d={value} fill="none" stroke="var(--color-indigo)" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Says how a signature was given, so a record shows who really signed. */
export function SignedVia({ via }: { via?: Via | null }) {
  const { t } = useLang();
  return via && via !== "paper" ? <span className="block text-xs text-muted">{t(viaLabels[via].ar, viaLabels[via].en)}</span> : null;
}

/** onPaper is given only to organisers, who may record a signature from the printed sheet. */
export function SignatureDialog({ name, onSave, onPaper, onClose, lockNote }: { name: string; onSave: (value: string) => void; onPaper?: () => void; onClose: () => void; lockNote?: boolean }) {
  const { t } = useLang();
  const [path, setPath] = useState("");
  const drawing = useRef(false);
  const point = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return `${Math.round(((e.clientX - r.left) / r.width) * W)} ${Math.round(((e.clientY - r.top) / r.height) * H)}`;
  };
  return (
    <Dialog title={t(`توقيع ${name}`, `Signature: ${name}`)} onClose={onClose}>
      <p className="mb-3 text-muted">{t("وقّع داخل الإطار بالإصبع أو القلم أو الفأرة.", "Sign inside the frame with a finger, pen or mouse.")}{lockNote && <b className="block text-ink">{t("بعد الحفظ لا يُحذف التوقيع إلا بموافقة مسؤول الموقع.", "Once saved, only a site admin can agree to remove it.")}</b>}</p>
      <svg
        viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t("مساحة التوقيع", "Signature area")} data-testid="pad"
        className="w-full touch-none cursor-crosshair rounded-lg border-2 border-indigo bg-ground"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drawing.current = true; const p = point(e); setPath((d) => `${d}M${p}L${p}`); }}
        onPointerMove={(e) => { if (drawing.current) { const p = point(e); setPath((d) => `${d} ${p}`); } }}
        onPointerUp={() => { drawing.current = false; }}
        onPointerCancel={() => { drawing.current = false; }}
      >
        <line x1={30} x2={W - 30} y1={H - 30} y2={H - 30} stroke="var(--color-field)" strokeDasharray="4 6" />
        <path d={path} fill="none" stroke="var(--color-indigo)" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button disabled={path.length < 40} onClick={() => onSave(path)}>{t("حفظ التوقيع", "Save signature")}</Button>
        <Button variant="outline" disabled={!path} onClick={() => setPath("")}>{t("مسح", "Clear")}</Button>
        {onPaper && <Button variant="quiet" onClick={onPaper}>{t("وقّع على الكشف الورقي", "Signed on the paper sheet")}</Button>}
      </div>
    </Dialog>
  );
}
