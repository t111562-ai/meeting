"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteMyAccount, saveProfile, type Outcome } from "@/app/account-actions";
import { useLang } from "@/lib/i18n";
import { siteRoleLabels } from "@/lib/labels";
import { saveNow } from "@/lib/store";
import type { Account, LinkChoice } from "@/lib/types";
import { AccountsPanel, roleOf } from "../account/AccountsPanel";
import { DetailFields, detailsOk } from "../account/DetailFields";
import { accountMessages } from "../account/messages";
import { PasswordPanel } from "../account/PasswordPanel";
import { PhotoPanel } from "../account/PhotoPanel";
import { SignOutButton } from "../account/SignOutButton";
import { HistoryPanel } from "../meeting/HistoryPanel";
import { Button } from "../ui/Button";
import { Confirm } from "../ui/Dialog";
import { Avatar } from "../ui/Avatar";
import { Panel } from "../ui/Panel";

export function ProfileScreen({ me, accounts, people }: { me: Account; accounts: Account[]; people: LinkChoice[] }) {
  const { t } = useLang();
  const router = useRouter();
  const [draft, setDraft] = useState<{ name: string; department: string; phone: string } | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<Outcome>("ok");

  const save = async () => {
    setTried(true);
    if (!draft || !detailsOk(draft)) return;
    setBusy(true);
    const r = await saveProfile(draft).catch((): Outcome => "failed");
    setProblem(r);
    if (r === "ok") { setDraft(null); router.refresh(); }
    setBusy(false);
  };
  const remove = async () => {
    setAsking(false);
    setBusy(true);
    await saveNow();
    const r = await deleteMyAccount().catch((): Outcome => "failed");
    if (r === "ok") return window.location.assign("/login");
    setProblem(r);
    setBusy(false);
  };
  const rows = [
    { label: t("الاسم", "Name"), value: me.name },
    { label: t("البريد الإلكتروني", "Email"), value: me.email, ltr: true },
    { label: t("الإدارة", "Department"), value: me.department },
    { label: t("رقم الهاتف", "Phone number"), value: me.phone, ltr: true },
    { label: t("كلمة السر", "Password"), value: "••••••••", ltr: true },
  ];

  return (
    <>
      <header className="lattice on-dark mb-5 flex flex-wrap items-center gap-4 rounded-2xl bg-brand-deep p-5 shadow-card sm:p-8">
        <Avatar name={me.name} photo={me.photo} className="size-16 text-2xl" />
        <div className="min-w-0 flex-1 basis-48"><h1 className="break-words font-display text-2xl font-bold sm:text-3xl"><bdi>{me.name}</bdi></h1><p className="text-muted">{me.department}{me.isApproved && ` · ${t(siteRoleLabels[roleOf(me)].ar, siteRoleLabels[roleOf(me)].en)}`}</p></div>
        <SignOutButton />
      </header>
      <div className="grid gap-5">
        {!me.isApproved && <p role="status" className="rounded-xl bg-saffron-soft p-4 text-saffron-ink">{t("حسابك بانتظار موافقة المسؤول.", "Your account is waiting for an admin to approve it.")}</p>}
        {problem !== "ok" && <p role="alert" className="rounded-xl bg-madder-soft p-4 text-madder">{t(accountMessages[problem].ar, accountMessages[problem].en)}</p>}
        <PhotoPanel me={me} />
        <Panel
          title={t("بياناتي", "My details")}
          action={!draft && <Button variant="outline" onClick={() => { setTried(false); setDraft({ name: me.name, department: me.department, phone: me.phone }); }}><Pencil size={16} />{t("تعديل", "Edit")}</Button>}
        >
          {draft ? (
            <form className="grid gap-4 sm:grid-cols-2" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
              <DetailFields value={draft} onChange={setDraft} showErrors={tried} />
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <Button type="submit" disabled={busy}>{t("حفظ التعديلات", "Save changes")}</Button>
                <Button variant="outline" onClick={() => setDraft(null)}>{t("إلغاء", "Cancel")}</Button>
              </div>
            </form>
          ) : (
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              {rows.map((r) => <div key={r.label} className="min-w-0"><dt className="text-sm text-muted">{r.label}</dt><dd className="break-words font-semibold"><bdi dir={r.ltr ? "ltr" : "auto"}>{r.value}</bdi></dd></div>)}
            </dl>
          )}
        </Panel>
        {me.isAdmin && <AccountsPanel accounts={accounts} people={people} meId={me.id} />}
        {me.isAdmin && <HistoryPanel meetingId={null} />}
        <PasswordPanel />
        <Panel title={t("حذف الحساب", "Delete account")} note={t("تُحذف بياناتك وصورتك ودخولك. تبقى الاجتماعات في السجل.", "Your details, photo and access are removed. Meetings stay on record.")}>
          <Button variant="danger" disabled={busy} onClick={() => setAsking(true)}><Trash2 size={18} />{t("حذف حسابي", "Delete my account")}</Button>
        </Panel>
      </div>
      {asking && (
        <Confirm
          title={t("حذف حسابك؟", "Delete your account?")} action={t("حذف نهائي", "Delete for good")} onClose={() => setAsking(false)} onConfirm={() => void remove()}
          body={t("يُحذف حسابك وبياناتك، ولا يمكن استرجاعهما.", "Your account and details will be removed. This cannot be undone.")}
        />
      )}
    </>
  );
}
