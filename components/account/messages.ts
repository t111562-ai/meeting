import type { AccountProblem } from "@/app/account-actions";

export const accountMessages: Record<AccountProblem, { ar: string; en: string }> = {
  setup: { ar: "الموقع غير مربوط بقاعدة البيانات. أضف SUPABASE_URL وSUPABASE_PUBLISHABLE_KEY في الإعدادات.", en: "The site is not connected to its database. Add SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY to the settings." },
  invalid: { ar: "تحقق من البيانات، ثم حاول مرة أخرى.", en: "Check the details, then try again." },
  wrong: { ar: "البريد أو كلمة السر غير صحيحة.", en: "The email or password is not right." },
  taken: { ar: "يوجد حساب بهذا البريد. سجّل الدخول.", en: "An account with this email exists. Sign in instead." },
  weak: { ar: "اختر كلمة سر أخرى من 8 أحرف أو أكثر.", en: "Choose a different password with 8 characters or more." },
  confirm: { ar: "أُنشئ الحساب، لكنه يحتاج تأكيد البريد قبل الدخول.", en: "The account exists but its email must be confirmed before signing in." },
  busy: { ar: "محاولات كثيرة. انتظر قليلاً ثم حاول.", en: "Too many attempts. Wait a little, then try again." },
  lastAdmin: { ar: "أنت المسؤول الوحيد. عيّن مسؤولاً آخر قبل حذف حسابك.", en: "You are the only admin. Make someone else an admin before deleting your account." },
  noMail: { ar: "الموقع لا يستطيع إرسال رسائل لهذا البريد بعد. راجع مسؤول الموقع.", en: "The site cannot send email to this address yet. Ask the site admin." },
  expired: { ar: "انتهت صلاحية الرابط، أو فُتح في متصفح آخر. اطلب رابطاً جديداً وافتحه في المتصفح نفسه.", en: "The link has expired or was opened in another browser. Ask for a new link and open it in the same browser." },
  photo: { ar: "تعذّر فتح هذه الصورة. اختر صورة بصيغة JPG أو PNG.", en: "This picture could not be opened. Choose a JPG or PNG." },
  failed: { ar: "تعذّر إكمال الطلب. تحقق من الإنترنت ثم حاول.", en: "That did not work. Check your connection, then try again." },
};
