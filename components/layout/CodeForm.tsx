"use client";

import { useState } from "react";
import { enterCode } from "@/app/actions";
import { useLang } from "@/lib/i18n";
import { reload } from "@/lib/store";
import { Button } from "../ui/Button";
import { Field, Input } from "../ui/Fields";
import { PageTitle } from "../ui/Panel";

/** Asks for the shared code once on each device. */
export function CodeForm() {
  const { t } = useLang();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<"wrong" | "offline" | null>(null);
  const send = async () => {
    setBusy(true);
    const ok = await enterCode(code).catch(() => null);
    if (ok) await reload();
    setProblem(ok ? null : ok === null ? "offline" : "wrong");
    setBusy(false);
  };
  return (
    <>
      <PageTitle title={t("أدخل رمز الموقع", "Enter the site code")} note={t("تكتبه مرة واحدة على هذا الجهاز. اطلبه من مسؤول الموقع.", "You type it once on this device. Ask the person who runs the site for it.")} />
      <form className="grid max-w-sm gap-4" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <Field
          label={t("الرمز", "Code")}
          error={problem === "wrong" ? t("الرمز غير صحيح. حاول مرة أخرى.", "That code is not right. Try again.") : problem === "offline" && t("تعذّر الاتصال. تحقق من الإنترنت.", "Could not connect. Check your connection.")}
        >
          <Input type="password" dir="ltr" autoComplete="current-password" value={code} onChange={(e) => setCode(e.target.value)} />
        </Field>
        <Button type="submit" disabled={busy || !code.trim()} className="justify-self-start">{busy ? t("جارٍ التحقق…", "Checking…") : t("دخول", "Open")}</Button>
      </form>
    </>
  );
}
