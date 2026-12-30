"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { linkAccount, setAccount, type Outcome } from "@/app/account-actions";
import { useLang } from "@/lib/i18n";
import { reload } from "@/lib/store";
import type { Account, LinkChoice } from "@/lib/types";
import { Avatar } from "../ui/Avatar";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Confirm } from "../ui/Dialog";
import { Field, Select } from "../ui/Fields";
import { Panel } from "../ui/Panel";

const waitingLabel = { ar: "بانتظار الموافقة", en: "Waiting", tone: "saffron" } as const;
const approvedLabel = { ar: "موافق عليه", en: "Approved", tone: "palm" } as const;
const adminLabel = { ar: "مسؤول", en: "Admin", tone: "brand" } as const;

/** Admins approve new accounts here. */
export function AccountsPanel({ accounts, people, meId }: { accounts: Account[]; people: LinkChoice[]; meId: string }) {
  const { t } = useLang();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const run = async (work: Promise<Outcome>) => {
    setBusy(true);
    const r = await work.catch((): Outcome => "failed");
    setFailed(r !== "ok");
    router.refresh();
    void reload();
    setBusy(false);
  };
  const change = (a: Account, approved: boolean, admin: boolean) => run(setAccount(a.id, approved, admin));
  const [asking, setAsking] = useState<Account | null>(null);
  const waiting = accounts.filter((a) => !a.isApproved).length;
  return (
    <Panel title={t("حسابات الموقع", "Site accounts")} note={t(`بانتظار موافقتك: ${waiting}`, `Waiting for your approval: ${waiting}`)}>
      {failed && <p role="alert" className="mb-3 text-madder">{t("لم يُحفظ التغيير. حاول مرة أخرى.", "The change was not saved. Try again.")}</p>}
      {accounts.filter((a) => a.isAdmin).length === 1 && <p className="mb-4 rounded-xl bg-saffron-soft p-3 text-sm text-saffron-ink">{t("للموقع مسؤول واحد فقط. عيّن مسؤولاً ثانياً حتى لا تتوقف إدارة الحسابات إذا تعذّر دخوله.", "The site has only one admin. Add a second so accounts can still be managed if the first cannot sign in.")}</p>}
      <ul className="divide-y divide-line">
        {accounts.map((a) => (
          <li key={a.id} className="grid gap-3 py-4 first:pt-0 last:pb-0 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
            <div className="flex min-w-0 items-start gap-3"><Avatar name={a.name} photo={a.photo} className="size-12" /><div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2"><b className="break-words">{a.name}</b><Badge label={a.isAdmin ? adminLabel : a.isApproved ? approvedLabel : waitingLabel} /></p>
              <p className="break-words text-sm text-muted">{a.department} · <bdi dir="ltr">{a.phone}</bdi></p>
              <p className="break-all text-sm text-muted"><bdi dir="ltr">{a.email}</bdi></p>
            </div></div>
            {a.isApproved && (
              <Field className="md:col-span-2 md:max-w-md" label={t("اسمه في الاجتماعات", "Their name in meetings")}>
                <Select
                  value={a.personId} onChange={(v) => void run(linkAccount(a.id, v))}
                  options={[
                    { value: "", text: t("غير مربوط", "Not linked") },
                    ...(a.personId ? [] : [{ value: "new", text: t(`شخص جديد: ${a.name}`, `New person: ${a.name}`) }]),
                    ...people.filter((p) => !p.taken || p.id === a.personId).map((p) => ({ value: p.id, text: p.email && p.email === a.email ? `${p.name} (${t("نفس البريد، تأكد منه", "same email, check it")})` : p.name })),
                  ]}
                />
              </Field>
            )}
            {a.id !== meId && (
              <div className="flex flex-wrap gap-2">
                {!a.isApproved && <Button disabled={busy} onClick={() => setAsking(a)}>{t("موافقة", "Approve")}</Button>}
                {a.isApproved && <Button variant="outline" disabled={busy} onClick={() => void change(a, true, !a.isAdmin)}>{a.isAdmin ? t("إلغاء المسؤولية", "Remove admin") : t("تعيين مسؤولاً", "Make admin")}</Button>}
                {a.isApproved && <Button variant="danger" disabled={busy} onClick={() => void change(a, false, false)}>{t("إيقاف الحساب", "Block")}</Button>}
              </div>
            )}
          </li>
        ))}
      </ul>
      {asking && (
        <Confirm
          title={t(`الموافقة على ${asking.name}؟`, `Approve ${asking.name}?`)} action={t("تأكدت منه، موافقة", "I checked, approve")} onClose={() => setAsking(null)}
          body={t(`لم يُتحقق من البريد ${asking.email}. اتصل بصاحب الحساب أو قابله وتأكد أنه هو من سجّل. بعد الموافقة يقرأ كل الاجتماعات غير السرية.`, `The address ${asking.email} has not been verified. Call or meet this person to confirm they signed up. Once approved, they can read every meeting that is not private.`)}
          onConfirm={() => { void change(asking, true, false); setAsking(null); }}
        />
      )}
    </Panel>
  );
}
