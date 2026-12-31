"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { linkAccount, setRole, type Outcome } from "@/app/account-actions";
import { useLang } from "@/lib/i18n";
import { reload } from "@/lib/store";
import { siteRoleLabels, type Label } from "@/lib/labels";
import type { Account, LinkChoice, SiteRole } from "@/lib/types";
import { Avatar } from "../ui/Avatar";
import { cx } from "../ui/cx";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Confirm } from "../ui/Dialog";
import { Choice, Field, Select } from "../ui/Fields";
import { Panel } from "../ui/Panel";

const waitingLabel = { ar: "بانتظار الموافقة", en: "Waiting", tone: "saffron" } as const;
const roles = { employee: siteRoleLabels.employee, manager: siteRoleLabels.manager, admin: siteRoleLabels.admin } as Record<SiteRole, Label>;
export const roleOf = (a: Account): SiteRole => (a.isAdmin ? "admin" : a.isManager ? "manager" : a.isApproved ? "employee" : "blocked");

/** Admins approve new accounts and choose their roles here. */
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
  const change = (a: Account, role: SiteRole) => run(setRole(a.id, role));
  const [asking, setAsking] = useState<{ account: Account; role: "employee" | "admin" } | null>(null);
  const rules: [SiteRole, string][] = [
    ["employee", t("يرى الاجتماعات التي اسمه فيها فقط. يرد على الدعوة ويوقّع ويعتمد أو يطلب تعديلاً.", "Sees only the meetings they are named in. Replies, signs, and approves or asks for changes.")],
    ["manager", t("ينشئ الاجتماعات، ويكتب معلومات وتوصيات ما أنشأه أو كان رئيسه أو مقرره.", "Creates meetings, and writes the details and recommendations of those they made, chair or keep the minutes of.")],
    ["admin", t("يدير كل الاجتماعات غير السرية والحسابات، ويوافق على إزالة التواقيع.", "Runs every meeting that is not private and the accounts, and agrees to remove signatures.")],
  ];
  const waiting = accounts.filter((a) => !a.isApproved).length;
  return (
    <Panel title={t("حسابات الموقع", "Site accounts")} note={t(`بانتظار موافقتك: ${waiting}`, `Waiting for your approval: ${waiting}`)}>
      {failed && <p role="alert" className="mb-3 text-madder">{t("لم يُحفظ التغيير. حاول مرة أخرى.", "The change was not saved. Try again.")}</p>}
      {accounts.filter((a) => a.isAdmin).length === 1 && <p className="mb-4 rounded-xl bg-saffron-soft p-3 text-sm text-saffron-ink">{t("للموقع مسؤول واحد فقط. عيّن مسؤولاً ثانياً حتى لا تتوقف إدارة الحسابات إذا تعذّر دخوله.", "The site has only one admin. Add a second so accounts can still be managed if the first cannot sign in.")}</p>}
      <dl className="mb-4 grid gap-2 rounded-xl bg-ground p-4 text-sm">{rules.map(([k, text]) => <div key={k}><dt className="inline font-bold">{t(siteRoleLabels[k].ar, siteRoleLabels[k].en)}: </dt><dd className="inline">{text}</dd></div>)}</dl>
      <ul className="divide-y divide-line">
        {accounts.map((a) => (
          <li key={a.id} className="grid gap-3 py-4 first:pt-0 last:pb-0 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
            <div className="flex min-w-0 items-start gap-3"><Avatar name={a.name} photo={a.photo} className="size-12" /><div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2"><b className="break-words">{a.name}</b><Badge label={a.isApproved ? siteRoleLabels[roleOf(a)] : waitingLabel} /></p>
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
              <div className={cx("flex flex-wrap items-center gap-2", a.isApproved && "md:col-span-2")}>
                {a.isApproved && <Choice name={t(`صلاحية ${a.name}`, `Role of ${a.name}`)} value={roleOf(a)} labels={roles} disabled={() => busy} onChange={(role) => { if (role === "admin") setAsking({ account: a, role }); else void change(a, role); }} />}
                {!a.isApproved && <Button disabled={busy} onClick={() => setAsking({ account: a, role: "employee" })}>{t("موافقة", "Approve")}</Button>}
                {a.isApproved && <Button variant="danger" disabled={busy} onClick={() => void change(a, "blocked")}>{t("إيقاف الحساب", "Block")}</Button>}
              </div>
            )}
          </li>
        ))}
      </ul>
      {asking?.role === "admin" && (
        <Confirm
          title={t(`تعيين ${asking.account.name} مسؤولاً للموقع؟`, `Make ${asking.account.name} a site admin?`)} action={t("تعيين", "Make admin")} onClose={() => setAsking(null)}
          body={t("سيرى كل الاجتماعات غير السرية، ويدير الحسابات، ويوافق على إزالة التواقيع.", "They will see every meeting that is not private, manage accounts and agree to remove signatures.")}
          onConfirm={() => { void change(asking.account, "admin"); setAsking(null); }}
        />
      )}
      {asking?.role === "employee" && (
        <Confirm
          title={t(`الموافقة على ${asking.account.name}؟`, `Approve ${asking.account.name}?`)} action={t("تأكدت منه، موافقة", "I checked, approve")} onClose={() => setAsking(null)}
          body={t(`لم يُتحقق من البريد ${asking.account.email}. اتصل بصاحب الحساب أو قابله وتأكد أنه هو من سجّل. يبدأ بصلاحية موظف، ولا يرى اجتماعاً حتى تربط حسابه باسمه.`, `The address ${asking.account.email} has not been verified. Call or meet this person to confirm they signed up. They start as an employee, and see no meeting until you link the account to their name.`)}
          onConfirm={() => { void change(asking.account, "employee"); setAsking(null); }}
        />
      )}
    </Panel>
  );
}
