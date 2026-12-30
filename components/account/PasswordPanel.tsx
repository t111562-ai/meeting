"use client";

import { useState } from "react";
import { changePassword, type Outcome } from "@/app/account-actions";
import { MIN_PASSWORD } from "@/lib/account-rules";
import { useLang } from "@/lib/i18n";
import { Button } from "../ui/Button";
import { Field, Input } from "../ui/Fields";
import { Panel } from "../ui/Panel";
import { accountMessages } from "./messages";

export function PasswordPanel() {
  const { t } = useLang();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Outcome | null>(null);
  const send = async () => {
    setBusy(true);
    const r = await changePassword(current, next).catch((): Outcome => "failed");
    if (r === "ok") { setCurrent(""); setNext(""); }
    setResult(r);
    setBusy(false);
  };
  const failed = result && result !== "ok" ? result : null;
  return (
    <Panel title={t("تغيير كلمة السر", "Change password")} note={t("كلمة السر محفوظة مشفرة ولا يمكن عرضها.", "Your password is stored encrypted and cannot be shown.")}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <Field label={t("كلمة السر الحالية", "Current password")}><Input type="password" dir="ltr" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} /></Field>
        <Field label={t("الجديدة (8 أحرف أو أكثر)", "New (8 characters or more)")}><Input type="password" dir="ltr" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
        <Button type="submit" variant="outline" className="justify-self-start" disabled={busy || !current || next.length < MIN_PASSWORD}>{t("تغيير", "Change")}</Button>
      </form>
      {result === "ok" && <p role="status" className="mt-3 text-sm text-palm">{t("تغيرت كلمة السر.", "Your password has changed.")}</p>}
      {failed && <p role="alert" className="mt-3 text-sm text-madder">{failed === "wrong" ? t("كلمة السر الحالية غير صحيحة.", "The current password is not right.") : t(accountMessages[failed].ar, accountMessages[failed].en)}</p>}
    </Panel>
  );
}
