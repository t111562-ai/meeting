import type { Problem } from "@/app/actions";

/** What to tell people when the database refuses something. */
export const problemText: Record<Problem, { ar: string; en: string }> = {
  setup: { ar: "الموقع غير مربوط بقاعدة البيانات.", en: "The site is not connected to its database." },
  signedOut: { ar: "انتهت جلستك. سجّل الدخول من جديد.", en: "Your session ended. Sign in again." },
  waiting: { ar: "حسابك بانتظار الموافقة.", en: "Your account is waiting for approval." },
  failed: { ar: "تعذّر إكمال الطلب. تحقق من الإنترنت ثم حاول.", en: "That did not work. Check your connection, then try again." },
  stale: { ar: "تغيّر المحضر قبل حفظ طلبك. راجع النسخة الظاهرة الآن ثم حاول.", en: "The minutes changed before your request was saved. Read the version shown now, then try again." },
  locked: { ar: "المحضر معتمد ومقفل. أعد فتحه قبل التعديل.", en: "These minutes are approved and locked. Reopen them before editing." },
  denied: { ar: "هذا الإجراء لمن يدير الاجتماع فقط.", en: "Only those who run the meeting can do this." },
  ownSignature: { ar: "لهذا الشخص حساب، ويوقّع من حسابه فقط.", en: "This person has an account and signs only from it." },
  invalid: { ar: "لم يُقبل الطلب. راجع البيانات ثم حاول.", en: "This was not accepted. Check the details, then try again." },
  missing: { ar: "لم يعد هذا العنصر موجوداً.", en: "This no longer exists." },
  incomplete: { ar: "المحضر غير مكتمل، فلم يُؤرشف.", en: "The minutes are not complete, so they were not archived." },
};
