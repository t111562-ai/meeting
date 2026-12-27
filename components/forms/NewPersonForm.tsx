"use client";

import { useState } from "react";
import { uid } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import type { Person } from "@/lib/types";
import { Button } from "../ui/Button";
import { Field, Input } from "../ui/Fields";

export function NewPersonForm({ onAdd, onCancel }: { onAdd: (p: Person) => void; onCancel: () => void }) {
  const { t } = useLang();
  const [f, setF] = useState({ name: "", title: "", dept: "", email: "" });
  const [tried, setTried] = useState(false);
  const badMail = !!f.email && !/^\S+@\S+\.\S+$/.test(f.email);
  const field = (key: keyof typeof f, label: string, error?: string | false) => (
    <Field label={label} error={error}>
      <Input dir={key === "email" ? "ltr" : "auto"} type={key === "email" ? "email" : "text"} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} />
    </Field>
  );
  const add = () => {
    setTried(true);
    if (f.name.trim() && !badMail) onAdd({ ...f, name: f.name.trim(), email: f.email.trim(), id: uid() });
  };
  return (
    <div className="mt-4 rounded-lg bg-stone-soft p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {field("name", t("الاسم", "Name"), tried && !f.name.trim() && t("اكتب الاسم", "Enter a name"))}
        {field("title", t("المسمى الوظيفي", "Job title"))}
        {field("dept", t("الإدارة أو الجهة", "Department"))}
        {field("email", t("البريد الإلكتروني", "Email"), tried && badMail && t("البريد غير مكتمل", "This email address is incomplete"))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={add}>{t("إضافة الشخص", "Add person")}</Button>
        <Button variant="outline" onClick={onCancel}>{t("إلغاء", "Cancel")}</Button>
      </div>
    </div>
  );
}
