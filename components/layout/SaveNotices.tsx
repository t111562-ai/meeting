"use client";

import { useLang } from "@/lib/i18n";
import { problemText } from "@/lib/problems";
import { dismissRefusal, saveNow, settleConflict, useStatus } from "@/lib/store";
import { Button } from "../ui/Button";

const box = "no-print mb-4 flex flex-wrap items-center gap-3 rounded-lg p-3";

/** Tells people when a change is not saved, was refused, or met someone else's change. */
export function SaveNotices() {
  const { t, tv } = useLang();
  const { saveFailed, refused, conflict } = useStatus();
  return (
    <>
      {saveFailed && (
        <div role="alert" className={`${box} bg-madder-soft text-madder`}>
          <p>{t("آخر تعديلاتك لم تُحفظ في قاعدة البيانات. لا تغلق الصفحة.", "Your latest changes are not saved to the database. Keep this page open.")}</p>
          <Button variant="outline" onClick={() => void saveNow()}>{t("حفظ مرة أخرى", "Save again")}</Button>
        </div>
      )}
      {refused && (
        <div role="alert" className={`${box} bg-madder-soft text-madder`}>
          <p>{t(problemText[refused].ar, problemText[refused].en)}</p>
          <Button variant="outline" onClick={dismissRefusal}>{t("حسناً", "OK")}</Button>
        </div>
      )}
      {conflict && (
        <div role="alert" className={`${box} bg-saffron-soft text-saffron-ink`}>
          <p>{t(`عدّل شخص آخر «${tv(conflict.title)}» قبلك، فلم يُحفظ تعديلك. الظاهر الآن نسخته.`, `Someone else changed “${tv(conflict.title)}” first, so your edit was not saved. Their version is shown now.`)}</p>
          <Button onClick={() => settleConflict(false)}>{t("اعتماد نسخته", "Keep theirs")}</Button>
          <Button variant="outline" onClick={() => settleConflict(true)}>{t("استبدالها بنسختي", "Replace with mine")}</Button>
        </div>
      )}
    </>
  );
}
