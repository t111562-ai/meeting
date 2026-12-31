import type {
  Ballot, Channel, CommentState, DateState, HistoryEntry, MeetingType, Mode, NoticeKind, Outcome, Presence, Priority, ProposalState, Quorum, RecStatus, Role, Rsvp, SiteRole, Via,
} from "./types";

export type Tone = "brand" | "madder" | "indigo" | "saffron" | "palm" | "stone";
export interface Label { ar: string; en: string; tone: Tone }
const l = (ar: string, en: string, tone: Tone = "stone"): Label => ({ ar, en, tone });

export const roleLabels: Record<Role, Label> = {
  chair: l("رئيس الاجتماع", "Chair", "brand"),
  secretary: l("مقرر الاجتماع", "Secretary", "indigo"),
  member: l("عضو", "Member"),
  guest: l("ضيف", "Guest", "saffron"),
};
export const rsvpLabels: Record<Rsvp, Label> = {
  pending: l("لم يرد", "No reply"),
  yes: l("سيحضر", "Attending", "palm"),
  no: l("معتذر", "Declined", "madder"),
  postpone: l("يطلب التأجيل", "Asks to postpone", "saffron"),
};
export const presenceLabels: Record<Presence, Label> = {
  present: l("حاضر", "Present", "palm"),
  late: l("متأخر", "Late", "saffron"),
  excused: l("معتذر", "Excused", "indigo"),
  absent: l("غائب", "Absent", "madder"),
};
export const typeLabels: Record<MeetingType, Label> = {
  board: l("مجلس إدارة", "Board", "brand"),
  committee: l("لجنة", "Committee", "indigo"),
  department: l("إدارة", "Department", "palm"),
  project: l("مشروع", "Project", "saffron"),
};
export const modeLabels: Record<Mode, Label> = {
  inPerson: l("حضوري", "In person"),
  online: l("عن بُعد", "Online"),
  hybrid: l("حضوري وعن بُعد", "Hybrid"),
};
export const outcomeLabels: Record<Outcome, Label> = {
  done: l("اكتملت مناقشته", "Concluded", "palm"),
  continue: l("يُستكمل لاحقاً", "Continue next time", "saffron"),
  skipped: l("لم يُناقش", "Not discussed"),
};
export const recStatusLabels: Record<RecStatus, Label> = {
  open: l("لم تبدأ", "Not started"),
  progress: l("قيد التنفيذ", "In progress", "indigo"),
  done: l("نُفذت", "Done", "palm"),
};
export const priorityLabels: Record<Priority, Label> = {
  normal: l("عادية", "Normal"),
  high: l("عاجلة", "Urgent", "madder"),
};
export const proposalLabels: Record<ProposalState, Label> = {
  study: l("قيد الدراسة", "Under study", "saffron"),
  accepted: l("مقبول", "Accepted", "palm"),
  declined: l("غير معتمد", "Declined"),
};
export const quorumLabels: Record<Quorum, Label> = {
  majority: l("أكثر من النصف", "More than half", "indigo"),
  two_thirds: l("الثلثان", "Two thirds", "indigo"),
  none: l("بدون نصاب", "No quorum", "indigo"),
};
export const ballotLabels: Record<Ballot, Label> = {
  for: l("موافق", "For", "palm"),
  against: l("معترض", "Against", "madder"),
  abstain: l("متحفظ", "Abstained", "saffron"),
};
export const commentLabels: Record<CommentState, Label> = {
  open: l("بانتظار الرد", "Waiting for an answer", "saffron"),
  accepted: l("أُخذ بها", "Accepted", "palm"),
  declined: l("لم يؤخذ بها", "Not accepted"),
};
export const approvalLabels: Record<"approved" | "changes" | "waiting", Label> = {
  approved: l("تم التوقيع", "Signed", "palm"),
  changes: l("طلب تعديلاً", "Asked for changes", "saffron"),
  waiting: l("لم يوقّع بعد", "Not signed yet"),
};
export const siteRoleLabels: Record<SiteRole, Label> = {
  blocked: l("بدون صلاحية", "No access", "saffron"),
  employee: l("موظف", "Employee", "palm"),
  manager: l("مدير", "Manager", "indigo"),
  admin: l("مسؤول الموقع", "Site admin", "brand"),
};
export const dateLabels: Record<DateState, Label> = {
  decided: l("تاريخ مقرر", "Decided", "palm"),
  pending: l("سيُقرر لاحقاً", "To be decided", "saffron"),
};
export const noticeLabels: Record<NoticeKind, Label> = {
  invite: l("دعوة", "Invitation", "indigo"),
  reminder: l("تذكير", "Reminder", "saffron"),
  update: l("تعديل موعد", "Change notice", "madder"),
};
export const channelLabels: Record<Channel, Label> = {
  site: l("إشعار داخل الموقع", "Notification on the site"),
  email: l("البريد", "Email"),
  whatsapp: l("واتساب", "WhatsApp"),
  copy: l("نسخ النص", "Copied text"),
  calendar: l("ملف التقويم", "Calendar file"),
};
export const viaLabels: Record<Via, Label> = {
  account: l("وقّع من حسابه", "Signed from their account", "palm"),
  device: l("وقّع على جهاز المنظم", "Signed on the organiser's device"),
  paper: l("موقّع ورقياً", "Signed on paper", "indigo"),
};
export const actionLabels: Record<HistoryEntry["action"], Label> = {
  created: l("أنشأ الاجتماع", "Created the meeting", "indigo"),
  edited: l("عدّل", "Edited"),
  notified: l("سجّل إشعاراً لعدد من المدعوين", "Logged a notice to invitees", "saffron"),
  replied: l("سجّل رداً", "Recorded a reply"),
  attendance: l("عدّل الحضور", "Changed attendance"),
  signed: l("توقيع حضور", "Attendance signature", "palm"),
  approved: l("توقيع المحضر", "Minutes signature", "palm"),
  archived: l("اعتمد وأرشف", "Approved and archived", "palm"),
  reopened: l("أعاد فتح المحضر", "Reopened the minutes", "madder"),
  deleted: l("حذف الاجتماع", "Deleted the meeting", "madder"),
  document: l("عدّل مستنداً", "Changed a document"),
  followup: l("حدّث المتابعة", "Updated the follow-up", "indigo"),
  hidden: l("جعل الاجتماع سرياً", "Made the meeting private", "madder"),
  shown: l("ألغى سرية الاجتماع", "Made the meeting open"),
  review: l("أرسل المحضر للاعتماد", "Sent the minutes for approval", "indigo"),
  changes: l("طلب تعديل المحضر", "Asked for changes to the minutes", "saffron"),
  unsign_ask: l("طلب إزالة توقيع", "Asked to remove a signature", "saffron"),
  unsign_no: l("رفض إزالة توقيع", "Refused to remove a signature"),
  unsigned: l("وافق على إزالة توقيع", "Removed a signature", "madder"),
  voted: l("سجّل صوتاً", "Recorded a vote", "indigo"),
  comment: l("ملاحظة على المحضر", "Comment on the minutes", "saffron"),
  restored: l("استرجع من نسخة", "Restored from a copy", "saffron"),
};
export const sectionLabels: Record<string, Label> = {
  details: l("بيانات الاجتماع", "Meeting details"),
  participants: l("المشاركون", "Participants"),
  agenda: l("المحاور", "Agenda"),
  documents: l("المستندات", "Documents"),
  minutes: l("المحضر", "Minutes"),
};
