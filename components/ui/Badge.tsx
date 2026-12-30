"use client";

import { useLang } from "@/lib/i18n";
import type { Label, Tone } from "@/lib/labels";
import { cx } from "./cx";

const tones: Record<Tone, string> = {
  brand: "bg-gold-soft text-gold-ink",
  madder: "bg-madder-soft text-madder",
  indigo: "bg-indigo-soft text-indigo",
  saffron: "bg-saffron-soft text-saffron-ink",
  palm: "bg-palm-soft text-palm",
  stone: "bg-stone-soft text-stone",
};

export function Badge({ label, className }: { label: Label; className?: string }) {
  const { t } = useLang();
  return (
    <span className={cx("inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-xs font-semibold", tones[label.tone], className)}>
      {t(label.ar, label.en)}
    </span>
  );
}
