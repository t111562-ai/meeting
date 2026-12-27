import type {
  Channel, DateState, MeetingType, Mode, NoticeKind, Outcome, Presence, Priority, ProposalState, RecStatus, Role, Rsvp,
} from "./types";

export type Tone = "madder" | "indigo" | "saffron" | "palm" | "stone";
export interface Label { ar: string; en: string; tone: Tone }
const l = (ar: string, en: string, tone: Tone = "stone"): Label => ({ ar, en, tone });

export const roleLabels: Record<Role, Label> = {
  chair: l("رئيس الاجتماع", "Chair", "madder"),
  secretary: l("مقرر الاجتماع", "Secretary", "indigo"),
  member: l("عضو", "Member"),
  guest: l("ضيف", "Guest", "saffron"),
};
export const rsvpLabels: Record<Rsvp, Label> = {
  pending: l("لم يرد", "No reply"),
  yes: l("سيحضر", "Attending", "palm"),
  no: l("معتذر", "Declined", "madder"),
};
export const presenceLabels: Record<Presence, Label> = {
  present: l("حاضر", "Present", "palm"),
  late: l("متأخر", "Late", "saffron"),
  excused: l("معتذر", "Excused", "indigo"),
  absent: l("غائب", "Absent", "madder"),
};
export const typeLabels: Record<MeetingType, Label> = {
  board: l("مجلس إدارة", "Board", "madder"),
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
  email: l("البريد", "Email"),
  whatsapp: l("واتساب", "WhatsApp"),
  copy: l("نسخ النص", "Copied text"),
  calendar: l("ملف التقويم", "Calendar file"),
};
