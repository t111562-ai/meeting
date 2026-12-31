import type { Problem } from "@/app/actions";

/** What to tell people when the database refuses something. */
export const problemText: Record<Problem, { ar: string; en: string }> = {
  setup: { ar: "الموقع غير مربوط بقاعدة البيانات.", en: "The site is not connected to its database." },
  signedOut: { ar: "انتهت جلستك. سجّل الدخول من جديد.", en: "Your session ended. Sign in again." },
  waiting: { ar: "حسابك بانتظار الموافقة.", en: "Your account is waiting for approval." },
  failed: { ar: "تعذّر إكمال الطلب. تحقق من الإنترنت ثم حاول.", en: "That did not work. Check your connection, then try again." },
  stale: { ar: "تغيّر المحضر قبل حفظ طلبك. راجع النسخة الظاهرة الآن ثم حاول.", en: "The minutes changed before your request was saved. Read the version shown now, then try again." },
  locked: { ar: "المحضر معتمد ومقفل. لا يُعدّل إلا بعد أن يعيد مسؤول الموقع فتحه.", en: "These minutes are approved and locked. A site admin must reopen them before any change." },
  signed: { ar: "يوجد توقيع محفوظ. لا يُحذف ولا يُعدّل ما تحته إلا بموافقة مسؤول الموقع.", en: "There is a saved signature. It cannot be removed, or what it covers changed, unless a site admin agrees." },
  notSent: { ar: "رجع المحضر مسودة. انتظر إرساله للاعتماد ثم وقّع.", en: "The minutes are a draft again. Wait until they are sent for approval, then sign." },
  asked: { ar: "يوجد طلب سابق بانتظار مسؤول الموقع.", en: "An earlier request is still waiting for a site admin." },
  denied: { ar: "لا تسمح صلاحيتك بهذا الإجراء.", en: "Your role does not allow this." },
  ownSignature: { ar: "لهذا الشخص حساب، ويوقّع من حسابه فقط.", en: "This person has an account and signs only from it." },
  ownVote: { ar: "صوّت هذا العضو من حسابه، ولا يغيّره غيره.", en: "This member voted from their account, and only they can change it." },
  noQuorum: { ar: "لم يكتمل النصاب، فلم يُسجل الصوت.", en: "There is no quorum, so the vote was not recorded." },
  invalid: { ar: "لم يُقبل الطلب. راجع البيانات ثم حاول.", en: "This was not accepted. Check the details, then try again." },
  missing: { ar: "لم يعد هذا العنصر موجوداً.", en: "This no longer exists." },
  incomplete: { ar: "المحضر غير مكتمل. راجع قائمة النواقص.", en: "The minutes are not complete. Check the list of what is missing." },
};
