"use client";

import { fmtStamp, fmtTime } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { presenceLabels, roleLabels } from "@/lib/labels";
import type { Meeting } from "@/lib/types";
import { SignatureMark, SignedVia } from "./Signature";

/** The formal names-and-signatures table, used on paper and in the archived record. */
export function AttendanceSheet({ meeting: m }: { meeting: Meeting }) {
  const { t, tv, lang } = useLang();
  const cell = "border border-field px-2 py-1.5 text-start align-middle";
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[40rem] border-collapse text-sm print:min-w-0">
        <thead className="bg-brand-deep text-white">
          <tr>{["#", t("الاسم", "Name"), t("المسمى والإدارة", "Title and department"), t("الصفة", "Role"), t("الحالة", "Status"), t("وقت الحضور", "Arrived"), t("التوقيع", "Signature")].map((h) => <th key={h} scope="col" className={cell}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {m.participants.map((p, i) => (
            <tr key={p.id} className="h-14">
              <td className={cell}>{i + 1}</td>
              <td className={`${cell} font-semibold`}>{tv(p.name)}</td>
              <td className={cell}>{[tv(p.title), tv(p.dept)].filter(Boolean).join(t("، ", ", "))}</td>
              <td className={cell}>{t(roleLabels[p.role].ar, roleLabels[p.role].en)}</td>
              <td className={cell}>{p.presence && t(presenceLabels[p.presence].ar, presenceLabels[p.presence].en)}</td>
              <td className={`${cell} whitespace-nowrap`}>{p.arrivedAt && fmtTime(p.arrivedAt, lang)}</td>
              <td className={`${cell} w-32`}><SignatureMark value={p.signature} name={tv(p.name)} className="h-10 w-28" />{p.signature && <SignedVia via={p.signedVia} />}{p.signature && p.signedAt && <span className="block text-xs text-muted">{fmtStamp(p.signedAt, lang)}</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
