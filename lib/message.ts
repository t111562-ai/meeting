import { endTime, fmtDate, fmtDuration, fmtTime } from "./format";
import { pick } from "./pick";
import { modeLabels } from "./labels";
import { person } from "./meeting";
import type { Lang, Meeting, NoticeKind } from "./types";

export function noticeSubject(m: Meeting, kind: NoticeKind, lang: Lang) {
  const lead = {
    invite: { ar: "دعوة لحضور اجتماع", en: "Meeting invitation" },
    reminder: { ar: "تذكير باجتماع", en: "Meeting reminder" },
    update: { ar: "تعديل على موعد أو مكان اجتماع", en: "Meeting time or place changed" },
  }[kind][lang];
  return `${lead}: ${pick(m.title, lang)}`;
}

export function place(m: Meeting, lang: Lang) {
  if (m.mode === "online") return modeLabels.online[lang];
  return [m.building, m.room].map((v) => pick(v, lang)).filter(Boolean).join(lang === "ar" ? "، " : ", ");
}

export function noticeBody(m: Meeting, kind: NoticeKind, lang: Lang) {
  const ar = lang === "ar";
  const row = (a: string, e: string, v: string) => `${ar ? a : e}: ${v}`;
  const lines = [
    ar ? "السلام عليكم ورحمة الله وبركاته،" : "Good day,",
    "",
    {
      invite: ar ? "يسرنا دعوتكم لحضور الاجتماع التالي:" : "You are invited to the following meeting:",
      reminder: ar ? "نذكركم بموعد الاجتماع التالي:" : "This is a reminder of the following meeting:",
      update: ar ? "نحيطكم علماً بتعديل بيانات الاجتماع، والبيانات المعتمدة هي:" : "The meeting details have changed. The correct details are:",
    }[kind],
    "",
    row("الاجتماع", "Meeting", `${pick(m.title, lang)} (${m.ref})`),
    row("التاريخ", "Date", fmtDate(m.date, lang)),
    row("الوقت", "Time", `${fmtTime(m.time, lang)} - ${fmtTime(endTime(m.time, m.duration), lang)}`),
    row("المدة", "Duration", fmtDuration(m.duration, lang)),
  ];
  if (m.mode !== "online") {
    lines.push(row("المكان", "Location", pick(m.building, lang)), row("القاعة", "Room", pick(m.room, lang)));
  }
  if (m.mode !== "inPerson" && m.link) lines.push(row("رابط الحضور عن بُعد", "Join online", m.link));
  if (m.agenda.length) {
    lines.push("", ar ? "محاور الاجتماع:" : "Agenda:");
    m.agenda.forEach((a, i) => lines.push(`${i + 1}. ${pick(a.title, lang)} (${fmtDuration(a.minutes, lang)})`));
  }
  if (m.docs.length) {
    lines.push("", ar ? "الأوراق والمستندات المطلوبة:" : "Papers and documents:");
    m.docs.forEach((d) => {
      const owner = person(m, d.ownerId);
      lines.push(`- ${pick(d.title, lang)}${owner ? ` (${pick(owner.name, lang)})` : ""}${d.link ? ` ${d.link}` : ""}`);
    });
  }
  lines.push("", ar ? "نرجو تأكيد الحضور أو الاعتذار بالرد على هذه الرسالة." : "Please reply to confirm or decline.");
  return lines.join("\n");
}

export function mailLink(m: Meeting, emails: string[], kind: NoticeKind, lang: Lang) {
  const base = `mailto:?bcc=${emails.map(encodeURIComponent).join(",")}&subject=${encodeURIComponent(noticeSubject(m, kind, lang))}`;
  const full = `${base}&body=${encodeURIComponent(noticeBody(m, kind, lang))}`;
  // Windows drops very long mail links, so long messages travel by clipboard instead.
  return full.length <= 1900 ? { href: full, needsPaste: false } : { href: base, needsPaste: true };
}

export function calendarFile(m: Meeting, lang: Lang) {
  const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const start = new Date(`${m.date}T${m.time}`);
  const esc = (s: string) => s.replace(/([\\;,])/g, "\\$1").replace(/\n/g, "\\n");
  const fold = (s: string) => (s.match(/[\s\S]{1,24}/gu) ?? []).join("\r\n ");
  const alarm = (trigger: string) => ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(pick(m.title, lang))}`, `TRIGGER:${trigger}`, "END:VALARM"];
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Mahdar//Meetings//EN", "METHOD:PUBLISH", "BEGIN:VEVENT",
    `UID:${m.id}@mahdar.example`, `SEQUENCE:${m.rev}`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(new Date(start.getTime() + m.duration * 60000))}`, `SUMMARY:${esc(pick(m.title, lang))}`,
    `LOCATION:${esc(place(m, lang))}`, `DESCRIPTION:${esc(noticeBody(m, "invite", lang))}`,
    ...alarm("-P1D"), ...alarm("-PT30M"), "END:VEVENT", "END:VCALENDAR",
  ].map(fold).join("\r\n") + "\r\n";
}

export function download(name: string, content: string | Blob, type: string) {
  const url = URL.createObjectURL(typeof content === "string" ? new Blob([content], { type }) : content);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
