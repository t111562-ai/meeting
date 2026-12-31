"use client";

import { UserX } from "lucide-react";
import { useLang } from "@/lib/i18n";
import type { Me } from "@/lib/types";

/** An employee whose account is not linked to a name sees no meetings, so this says why. */
export function NotLinked({ me }: { me: Me }) {
  const { t } = useLang();
  if (me.canWrite || me.personId) return null;
  return (
    <p role="status" className="mb-6 flex items-start gap-3 rounded-xl bg-saffron-soft p-4 text-saffron-ink">
      <UserX size={20} aria-hidden className="mt-0.5 shrink-0" />
      {t("حسابك غير مربوط باسمك في الاجتماعات، فلا يظهر لك أي اجتماع. اطلب من مسؤول الموقع ربطه.", "Your account is not linked to your name in meetings, so none are shown. Ask a site admin to link it.")}
    </p>
  );
}
