"use client";

import { LogOut } from "lucide-react";
import { useState } from "react";
import { signOut } from "@/app/account-actions";
import { useLang } from "@/lib/i18n";
import { saveNow } from "@/lib/store";
import { Button } from "../ui/Button";

export function SignOutButton() {
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  const leave = async () => {
    setBusy(true);
    await saveNow();
    await signOut().catch(() => undefined);
    window.location.assign("/login");
  };
  return <Button variant="outline" disabled={busy} onClick={() => void leave()}><LogOut size={18} />{t("تسجيل الخروج", "Log out")}</Button>;
}
