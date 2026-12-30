"use client";

import { Lock, LockOpen } from "lucide-react";
import { useState } from "react";
import { useLang } from "@/lib/i18n";
import { setPrivacy } from "@/lib/store";
import type { Meeting } from "@/lib/types";
import { Button } from "../ui/Button";
import { Confirm } from "../ui/Dialog";

export function PrivateMark() {
  const { t } = useLang();
  return <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-gold px-2 py-0.5 text-xs font-semibold text-brand-deep"><Lock size={12} aria-hidden />{t("سري", "Private")}</span>;
}

/** Hides a meeting from everyone but its people, or opens it to all approved accounts. */
export function PrivacyButton({ meeting: m }: { meeting: Meeting }) {
  const { t } = useLang();
  const [asking, setAsking] = useState(false);
  const Icon = m.isPrivate ? LockOpen : Lock;
  return (
    <>
      <Button variant="outline" onClick={() => setAsking(true)}><Icon size={16} />{m.isPrivate ? t("إلغاء السرية", "Make open") : t("جعله سرياً", "Make private")}</Button>
      {asking && (
        <Confirm
          title={m.isPrivate ? t("إلغاء سرية الاجتماع؟", "Make this meeting open?") : t("جعل الاجتماع سرياً؟", "Make this meeting private?")}
          action={m.isPrivate ? t("إلغاء السرية", "Make open") : t("جعله سرياً", "Make private")} onClose={() => setAsking(false)}
          body={m.isPrivate
            ? t("سيقرأه كل صاحب حساب موافق عليه، مع محضره وملفاته.", "Every approved account will be able to read it, with its minutes and files.")
            : t("سيختفي عن الجميع، حتى مسؤول الموقع، إلا منشئه والمشاركين فيه.", "It will disappear for everyone, even site admins, except its creator and participants.")}
          onConfirm={() => { setAsking(false); void setPrivacy(m.id, !m.isPrivate); }}
        />
      )}
    </>
  );
}
