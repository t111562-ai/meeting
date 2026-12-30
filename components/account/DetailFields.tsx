"use client";

import { validPhone, validText } from "@/lib/account-rules";
import { useLang } from "@/lib/i18n";
import { Field, Input } from "../ui/Fields";

export interface Details { name: string; department: string; phone: string }
export const detailsOk = (d: Details) => validText(d.name) && validText(d.department) && validPhone(d.phone);

/** Name, department and phone, used when signing up and when editing the profile. */
export function DetailFields({ value, onChange, showErrors }: { value: Details; onChange: (d: Details) => void; showErrors: boolean }) {
  const { t } = useLang();
  return (
    <>
      <Field label={t("الاسم", "Name")} error={showErrors && !validText(value.name) && t("اكتب اسمك", "Enter your name")}>
        <Input dir="auto" autoComplete="name" maxLength={120} value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} />
      </Field>
      <Field label={t("الإدارة", "Department")} error={showErrors && !validText(value.department) && t("اكتب اسم الإدارة", "Enter your department")}>
        <Input dir="auto" autoComplete="organization" maxLength={120} value={value.department} onChange={(e) => onChange({ ...value, department: e.target.value })} />
      </Field>
      <Field label={t("رقم الهاتف", "Phone number")} error={showErrors && !validPhone(value.phone) && t("اكتب رقماً من 8 أرقام أو أكثر", "Enter a number with 8 digits or more")}>
        <Input dir="ltr" type="tel" autoComplete="tel" value={value.phone} onChange={(e) => onChange({ ...value, phone: e.target.value })} />
      </Field>
    </>
  );
}
