"use client";

import Link from "next/link";
import { useState } from "react";
import { finishReset, type Outcome } from "@/app/account-actions";
import { MIN_PASSWORD } from "@/lib/account-rules";
import { useLang } from "@/lib/i18n";
import { accountMessages } from "../account/messages";
import { AuthLayout } from "../layout/AuthLayout";
import { Button, LinkButton } from "../ui/Button";
import { Field, Input } from "../ui/Fields";

/** Opened from the link in the reset email. */
export function ResetScreen({ code }: { code: string }) {
  const { t } = useLang();
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Outcome>(code ? "ok" : "expired");
  const send = async () => {
    setTried(true);
    if (password.length < MIN_PASSWORD || password !== again) return;
    setBusy(true);
    const r = await finishReset(code, password).catch((): Outcome => "failed");
    if (r === "ok") return window.location.assign("/");
    setProblem(r);
    setBusy(false);
  };
  const failed = problem !== "ok" && <p role="alert" className="rounded-xl bg-madder-soft p-3 text-madder">{t(accountMessages[problem].ar, accountMessages[problem].en)}</p>;
  if (problem === "expired") return <AuthLayout title={t("كلمة سر جديدة", "New password")}><div className="grid justify-items-start gap-4">{failed}<LinkButton href="/login">{t("طلب رابط جديد", "Ask for a new link")}</LinkButton></div></AuthLayout>;
  return (
    <AuthLayout title={t("كلمة سر جديدة", "New password")} note={t("بعد الحفظ تخرج الأجهزة الأخرى من حسابك.", "Your other devices are signed out once you save.")}>
      <form noValidate className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <Field label={t("كلمة السر الجديدة (8 أحرف أو أكثر)", "New password (8 characters or more)")} error={tried && password.length < MIN_PASSWORD && t("اكتب 8 أحرف أو أكثر", "Enter 8 characters or more")}>
          <Input type="password" dir="ltr" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Field label={t("اكتبها مرة ثانية", "Type it again")} error={tried && password !== again && t("الكلمتان غير متطابقتين", "The two passwords do not match")}>
          <Input type="password" dir="ltr" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
        </Field>
        {failed}
        <Button type="submit" disabled={busy}>{t("حفظ كلمة السر", "Save password")}</Button>
        <Link href="/login" className="text-center text-sm font-semibold text-link underline">{t("رجوع لتسجيل الدخول", "Back to sign in")}</Link>
      </form>
    </AuthLayout>
  );
}
