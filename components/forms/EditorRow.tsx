"use client";

import { Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { useLang } from "@/lib/i18n";
import { IconButton } from "../ui/Button";
import { cx } from "../ui/cx";

/** A removable row in any editable list. */
export function EditorRow({ onRemove, marker = "bg-stone", children }: { onRemove: () => void; marker?: string; children: ReactNode }) {
  const { t } = useLang();
  return (
    <li className="flex overflow-hidden rounded-xl border border-line bg-surface">
      <span aria-hidden className={cx("ms-3 mt-5 size-3 shrink-0 rounded-full", marker)} />
      <div className="grid min-w-0 flex-1 gap-3 p-3">{children}</div>
      <IconButton label={t("حذف", "Remove")} onClick={onRemove} className="m-1"><Trash2 size={18} /></IconButton>
    </li>
  );
}
