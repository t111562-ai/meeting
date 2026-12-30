"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { setAccount } from "@/app/account-actions";
import { useLang } from "@/lib/i18n";
import { reload } from "@/lib/store";
import type { Account } from "@/lib/types";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Panel } from "../ui/Panel";

const waitingLabel = { ar: "بانتظار الموافقة", en: "Waiting", tone: "saffron" } as const;
const approvedLabel = { ar: "موافق عليه", en: "Approved", tone: "palm" } as const;
const adminLabel = { ar: "مسؤول", en: "Admin", tone: "madder" } as const;

/** Admins approve new accounts here. */
export function AccountsPanel({ accounts, meId }: { accounts: Account[]; meId: string }) {
  const { t } = useLang();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const change = async (a: Account, approved: boolean, admin: boolean) => {
    setBusy(true);
    const r = await setAccount(a.id, approved, admin).catch(() => "failed");
    setFailed(r !== "ok");
    router.refresh();
    void reload();
    setBusy(false);
  };
  const waiting = accounts.filter((a) => !a.isApproved).length;
  return (
    <Panel title={t("حسابات الموقع", "Site accounts")} note={t(`بانتظار موافقتك: ${waiting}`, `Waiting for your approval: ${waiting}`)}>
      {failed && <p role="alert" className="mb-3 text-madder">{t("لم يُحفظ التغيير. حاول مرة أخرى.", "The change was not saved. Try again.")}</p>}
      <ul className="divide-y divide-line">
        {accounts.map((a) => (
          <li key={a.id} className="grid gap-3 py-4 first:pt-0 last:pb-0 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2"><b className="break-words">{a.name}</b><Badge label={a.isAdmin ? adminLabel : a.isApproved ? approvedLabel : waitingLabel} /></p>
              <p className="break-words text-sm text-muted">{a.department} · <bdi dir="ltr">{a.phone}</bdi></p>
              <p className="break-all text-sm text-muted"><bdi dir="ltr">{a.email}</bdi></p>
            </div>
            {a.id !== meId && (
              <div className="flex flex-wrap gap-2">
                {!a.isApproved && <Button disabled={busy} onClick={() => void change(a, true, false)}>{t("موافقة", "Approve")}</Button>}
                {a.isApproved && <Button variant="outline" disabled={busy} onClick={() => void change(a, true, !a.isAdmin)}>{a.isAdmin ? t("إلغاء المسؤولية", "Remove admin") : t("تعيين مسؤولاً", "Make admin")}</Button>}
                {a.isApproved && <Button variant="danger" disabled={busy} onClick={() => void change(a, false, false)}>{t("إيقاف الحساب", "Block")}</Button>}
              </div>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
