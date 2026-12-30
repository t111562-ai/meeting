"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
import { useLang } from "@/lib/i18n";
import { quorumLabels } from "@/lib/labels";
import { quorum } from "@/lib/meeting";
import type { Meeting } from "@/lib/types";
import { cx } from "../ui/cx";

/** Says whether enough members are present for decisions to count. */
export function QuorumLine({ meeting: m, className }: { meeting: Meeting; className?: string }) {
  const { t } = useLang();
  const q = quorum(m);
  if (m.quorum === "none") return null;
  const rule = quorumLabels[m.quorum];
  const Icon = q.met ? CircleCheck : CircleAlert;
  return (
    <p className={cx("flex items-start gap-2 rounded-xl p-3 text-sm", q.met ? "bg-palm-soft text-palm" : "bg-saffron-soft text-saffron-ink", className)}>
      <Icon size={18} aria-hidden className="mt-0.5 shrink-0" />
      <span>
        <b>{q.met ? t("اكتمل النصاب.", "There is a quorum.") : t("لم يكتمل النصاب.", "There is no quorum.")}</b>{" "}
        {t(`الأعضاء الحاضرون ${q.here} من ${q.members}، والمطلوب ${q.need} (${rule.ar}). الضيوف لا يُحسبون.`, `Members present: ${q.here} of ${q.members}. Needed: ${q.need} (${rule.en.toLowerCase()}). Guests are not counted.`)}
      </span>
    </p>
  );
}
