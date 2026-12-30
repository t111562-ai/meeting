"use client";

import { useState } from "react";
import { signIn, signUp, type Outcome } from "@/app/account-actions";
import { MIN_PASSWORD, validEmail } from "@/lib/account-rules";
import { useLang } from "@/lib/i18n";
import { DetailFields, detailsOk } from "../account/DetailFields";
import { accountMessages } from "../account/messages";
import { Button } from "../ui/Button";
import { Choice, Field, Input } from "../ui/Fields";
import { Logo } from "../ui/Logo";
import { PageTitle, Panel } from "../ui/Panel";

type Mode = "in" | "up";

export function LoginScreen() {
  const { t } = useLang();
  const [mode, setMode] = useState<Mode>("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [details, setDetails] = useState({ name: "", department: "", phone: "" });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Outcome>("ok");
  const joining = mode === "up";
  const ready = validEmail(email.trim()) && (joining ? password.length >= MIN_PASSWORD && detailsOk(details) : !!password);

  const send = async () => {
    setTried(true);
    setProblem("ok");
    if (!ready) return;
    setBusy(true);
    const result = await (joining ? signUp({ ...details, email, password }) : signIn(email, password)).catch((): Outcome => "failed");
    // A full page load starts clean, with nothing left from an earlier account.
    if (result === "ok") return window.location.assign("/");
    setProblem(result);
    setBusy(false);
  };

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title={joining ? t("حساب جديد", "Create an account") : t("تسجيل الدخول", "Sign in")} note={joining ? t("بعد إنشاء الحساب يوافق عليه المسؤول لتشاهد الاجتماعات.", "Once created, an admin approves your account so you can see meetings.") : undefined} />
      <Panel>
        <Logo className="mx-auto mb-5 h-44 w-auto" />
        <div className="mb-5">
          <Choice<Mode>
            name={t("الدخول أو إنشاء حساب", "Sign in or sign up")} value={mode} onChange={(m) => { setMode(m); setTried(false); setProblem("ok"); }}
            labels={{ in: { ar: "تسجيل الدخول", en: "Sign in", tone: "brand" }, up: { ar: "حساب جديد", en: "Sign up", tone: "brand" } }}
          />
        </div>
        <form noValidate className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          {joining && <DetailFields value={details} onChange={setDetails} showErrors={tried} />}
          <Field label={t("البريد الإلكتروني", "Email")} error={tried && !validEmail(email.trim()) && t("اكتب بريداً صحيحاً", "Enter a valid email")}>
            <Input type="email" dir="ltr" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field
            label={joining ? t("كلمة السر (8 أحرف أو أكثر)", "Password (8 characters or more)") : t("كلمة السر", "Password")}
            error={tried && (joining ? password.length < MIN_PASSWORD && t("اكتب 8 أحرف أو أكثر", "Enter 8 characters or more") : !password && t("اكتب كلمة السر", "Enter your password"))}
          >
            <Input type="password" dir="ltr" autoComplete={joining ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          {problem !== "ok" && <p role="alert" className="rounded-lg bg-madder-soft p-3 text-madder">{t(accountMessages[problem].ar, accountMessages[problem].en)}</p>}
          <Button type="submit" disabled={busy}>{busy ? t("لحظة…", "One moment…") : joining ? t("إنشاء الحساب", "Create account") : t("دخول", "Sign in")}</Button>
        </form>
      </Panel>
    </div>
  );
}
