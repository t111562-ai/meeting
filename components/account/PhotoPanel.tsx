"use client";

import { Camera, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { savePhoto, type Outcome } from "@/app/account-actions";
import { useLang } from "@/lib/i18n";
import { shrinkPhoto } from "@/lib/photo";
import type { Account } from "@/lib/types";
import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/Button";
import { Panel } from "../ui/Panel";
import { accountMessages } from "./messages";

/** People add, change or remove their own photo here. */
export function PhotoPanel({ me }: { me: Account }) {
  const { t } = useLang();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Outcome>("ok");
  const save = async (file: File | null) => {
    setBusy(true);
    const work = async (): Promise<Outcome> => {
      if (!file) return savePhoto(null);
      const small = await shrinkPhoto(file);
      if (!small) return "photo";
      const form = new FormData();
      form.set("photo", small, "photo.jpg");
      return savePhoto(form);
    };
    const r = await work().catch((): Outcome => "failed");
    setProblem(r);
    if (r === "ok") router.refresh();
    setBusy(false);
  };
  return (
    <Panel title={t("صورتي", "My photo")} note={t("يراها أنت ومسؤولو الموقع فقط.", "Only you and the site admins can see it.")}>
      <div className="flex flex-wrap items-center gap-4">
        <Avatar name={me.name} photo={me.photo} className="size-24 text-4xl" />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={busy} onClick={() => input.current?.click()}><Camera size={18} />{busy ? t("جارٍ الحفظ…", "Saving…") : me.photo ? t("تغيير الصورة", "Change photo") : t("إضافة صورة", "Add a photo")}</Button>
          {me.photo && <Button variant="danger" disabled={busy} onClick={() => void save(null)}><Trash2 size={18} />{t("إزالة الصورة", "Remove photo")}</Button>}
        </div>
        <input
          ref={input} type="file" accept="image/*" hidden aria-label={t("اختيار صورة", "Choose a photo")}
          onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void save(file); }}
        />
      </div>
      {problem !== "ok" && <p role="alert" className="mt-3 text-madder">{t(accountMessages[problem].ar, accountMessages[problem].en)}</p>}
    </Panel>
  );
}
