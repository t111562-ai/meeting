"use client";

import { useState } from "react";
import { requestReset, signIn, signUp, type Outcome } from "@/app/account-actions";
import { MIN_PASSWORD, validEmail } from "@/lib/account-rules";
import { useLang } from "@/lib/i18n";
import { DetailFields, detailsOk } from "../account/DetailFields";
import { accountMessages } from "../account/messages";
import { Button } from "../ui/Button";
import { Field, Input } from "../ui/Fields";
import { AuthLayout } from "../layout/AuthLayout";
import { cx } from "../ui/cx";

type Mode = "in" | "up" | "forgot";

export function LoginScreen() {
  const { t } = useLang();
  const [mode, setMode] = useState<Mode>("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [details, setDetails] = useState({ name: "", department: "", phone: "" });
  const [tried, setTried] = useState(false);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Outcome>("ok");
  const joining = mode === "up";
  const ready = validEmail(email.trim()) && (joining ? password.length >= MIN_PASSWORD && detailsOk(details) : mode === "forgot" || !!password);

  const send = async () => {
    setTried(true);
    setProblem("ok");
    if (!ready) return;
    setBusy(true);
    if (mode === "forgot") {
      const r = await requestReset(email).catch((): Outcome => "failed");
      setSent(r === "ok");
      setProblem(r);
      setBusy(false);
      return;
    }
    const result = await (joining ? signUp({ ...details, email, password }) : signIn(email, password)).catch((): Outcome => "failed");
    // A full page load starts clean, with nothing left from an earlier account.
    if (result === "ok") return window.location.assign("/");
    setProblem(result);
    setBusy(false);
  };

  const pick = (next: Mode) => { setMode(next); setTried(false); setProblem("ok"); setSent(false); };
  const titles = { in: t("تسجيل الدخول", "Sign in"), up: t("حساب جديد", "Create an account"), forgot: t("نسيت كلمة السر", "Forgotten password") };
  const notes = {
    in: undefined,
    up: t("بعد إنشاء الحساب يوافق عليه المسؤول لتشاهد الاجتماعات.", "Once created, an admin approves your account so you can see meetings."),
    forgot: t("اكتب بريدك، ونرسل لك رابطاً لاختيار كلمة سر جديدة.", "Enter your email and we will send a link to choose a new password."),
  };
  return (
    <AuthLayout title={titles[mode]} note={notes[mode]}>
      {mode !== "forgot" && (
        <div role="group" aria-label={t("الدخول أو إنشاء حساب", "Sign in or sign up")} className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-ground p-1">
          {(["in", "up"] as const).map((x) => (
            <button key={x} type="button" aria-pressed={mode === x} onClick={() => pick(x)} className={cx("min-h-11 rounded-lg text-sm font-semibold transition-colors", mode === x ? "bg-surface text-ink shadow-card" : "text-muted hover:text-ink")}>
              {x === "in" ? t("تسجيل الدخول", "Sign in") : t("حساب جديد", "Sign up")}
            </button>
          ))}
        </div>
      )}
      {sent ? (
        <p role="status" className="rounded-xl bg-palm-soft p-4 text-palm">{t("إذا كان لهذا البريد حساب، ستصلك رسالة فيها الرابط. افتح الرابط في هذا المتصفح نفسه.", "If this address has an account, a message with the link is on its way. Open the link in this same browser.")}</p>
      ) : (
        <form noValidate className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          {joining && <DetailFields value={details} onChange={setDetails} showErrors={tried} />}
          <Field label={t("البريد الإلكتروني", "Email")} error={tried && !validEmail(email.trim()) && t("اكتب بريداً صحيحاً", "Enter a valid email")}>
            <Input type="email" dir="ltr" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          {mode !== "forgot" && (
            <Field
              label={joining ? t("كلمة السر (8 أحرف أو أكثر)", "Password (8 characters or more)") : t("كلمة السر", "Password")}
              error={tried && (joining ? password.length < MIN_PASSWORD && t("اكتب 8 أحرف أو أكثر", "Enter 8 characters or more") : !password && t("اكتب كلمة السر", "Enter your password"))}
            >
              <Input type="password" dir="ltr" autoComplete={joining ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
          )}
          {problem !== "ok" && <p role="alert" className="rounded-xl bg-madder-soft p-3 text-madder">{t(accountMessages[problem].ar, accountMessages[problem].en)}</p>}
          <Button type="submit" className="min-h-12 text-base" disabled={busy}>{busy ? t("لحظة…", "One moment…") : joining ? t("إنشاء الحساب", "Create account") : mode === "in" ? t("دخول", "Sign in") : t("إرسال الرابط", "Send link")}</Button>
        </form>
      )}
      {!joining && <Button variant="quiet" className="mt-3 w-full" onClick={() => pick(mode === "in" ? "forgot" : "in")}>{mode === "in" ? t("نسيت كلمة السر؟", "Forgotten your password?") : t("رجوع لتسجيل الدخول", "Back to sign in")}</Button>}
    </AuthLayout>
  );
}
