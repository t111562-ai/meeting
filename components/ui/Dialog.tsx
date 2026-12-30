"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { useLang } from "@/lib/i18n";
import { Button, IconButton } from "./Button";

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useLang();
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);
  return (
    <dialog ref={ref} onClose={onClose} aria-label={title} className="no-print m-auto w-[min(36rem,calc(100vw-2rem))] rounded-2xl bg-surface shadow-lift p-4 text-ink sm:p-6">
      <header className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-display text-xl font-semibold">{title}</h2>
        <IconButton label={t("إغلاق", "Close")} onClick={() => ref.current?.close()}><X size={20} /></IconButton>
      </header>
      {children}
    </dialog>
  );
}

export function Confirm({ title, body, action, onConfirm, onClose }: { title: string; body: string; action: string; onConfirm: () => void; onClose: () => void }) {
  const { t } = useLang();
  return (
    <Dialog title={title} onClose={onClose}>
      <p className="mb-5 text-muted">{body}</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={onConfirm}>{action}</Button>
        <Button variant="outline" onClick={onClose}>{t("رجوع", "Go back")}</Button>
      </div>
    </Dialog>
  );
}
