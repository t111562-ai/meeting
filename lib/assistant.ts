import { endTime, fmtDate, fmtTime, today } from "./format";
import { pick } from "./pick";
import { modeLabels, presenceLabels, proposalLabels, recStatusLabels, roleLabels, rsvpLabels, typeLabels } from "./labels";
import { approvalOf, approvers, byDate, isBlank, isOverdue, person, statusLabel } from "./meeting";
import { place } from "./message";
import type { Data, Lang, Meeting, Txt } from "./types";

/* What the assistant knows: only the meetings the signed-in person may see. */

export interface Turn { from: "me" | "assistant"; text: string }
export const MAX_QUESTION = 500;

/** The person's meetings as plain facts, newest first, without signatures or addresses. */
export function facts(data: Data): string {
  const v = (x: Txt) => pick(x, "ar");
  const name = (m: Meeting, id: string) => { const p = person(m, id); return p ? v(p.name) : undefined; };
  const meetings = [...data.meetings].sort((a, b) => byDate(b, a)).slice(0, 60).map((m) => {
    const me = m.participants.find((p) => p.id === data.me.personId);
    return {
      number: m.ref, title: v(m.title), type: typeLabels[m.type], status: statusLabel(m), purpose: v(m.purpose) || undefined, date: m.date, start: m.time, end: endTime(m.time, m.duration), mode: modeLabels[m.mode],
      building: v(m.building) || undefined, room: v(m.room) || undefined, onlineLink: m.link || undefined,
      askersRole: me ? roleLabels[me.role] : undefined, askersReply: me ? rsvpLabels[me.rsvp] : undefined, askerSignedAttendance: me ? !!me.signature : undefined,
      people: m.participants.map((p) => ({ name: v(p.name), role: roleLabels[p.role].en, reply: rsvpLabels[p.rsvp].en, attendance: p.presence ? presenceLabels[p.presence].en : undefined })),
      agenda: m.agenda.map((a) => ({ topic: v(a.title), minutes: a.minutes, presenter: name(m, a.presenterId), discussion: v(a.discussion) || undefined, outcome: a.outcome ?? undefined })),
      documents: m.docs.map((d) => ({ title: v(d.title), preparedBy: name(m, d.ownerId), ready: d.ready, required: d.required })),
      recommendations: m.recs.map((r) => ({ text: v(r.text), owner: name(m, r.ownerId), isAskers: !!data.me.personId && r.ownerId === data.me.personId, due: r.due, status: recStatusLabels[r.status].en, overdue: isOverdue(r) })),
      proposals: m.proposals.map((p) => ({ text: v(p.text), by: name(m, p.byId), decision: proposalLabels[p.state].en })),
      dates: m.dates.map((d) => ({ what: v(d.title), state: d.state, date: d.date || undefined })),
      approval: m.reviewAt ? approvers(m).map((p) => ({ name: v(p.name), state: approvalOf(m, p).state })) : undefined,
      notes: v(m.notes) || undefined, nextMeeting: m.nextDate || undefined,
    };
  });
  return JSON.stringify(meetings);
}

/** Arabic letters are often typed in different ways, so they are made alike before comparing. */
const plain = (s: string) => s.toLowerCase().replace(/[\u064b-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[^\p{L}\p{N}\s-]/gu, " ");
const common = new Set(plain("اجتماع الاجتماع اجتماعات الاجتماعات لجنة اللجنة متى وين اين شنو ما ماهي هي هو من في على عن الى مع القادم الساعه موعد قاعه القاعه توصيات التوصيات meeting meetings the when where what who is are of in on for my next committee room time date recommendations").split(/\s+/));

/** The meeting a question names, by its number or by words of its title. */
function named(question: string, meetings: Meeting[]) {
  const words = plain(question).split(/\s+/).filter((w) => w.length > 2 && !common.has(w)).map((w) => w.replace(/^(وال|بال|لل|ال)/, ""));
  const scored = meetings.map((m) => {
    if (m.ref && question.includes(m.ref)) return { m, score: 100 };
    const title = plain(typeof m.title === "string" ? m.title : `${m.title.ar} ${m.title.en}`).split(/\s+/).map((w) => w.replace(/^(وال|بال|لل|ال)/, ""));
    return { m, score: words.filter((w) => w.length > 2 && title.includes(w)).length };
  });
  const best = Math.max(0, ...scored.map((s) => s.score));
  return best ? scored.filter((s) => s.score === best).map((s) => s.m) : [];
}

/** Whether a question names a meeting, so that an unknown name is never answered with another meeting. */
function namesOne(question: string) {
  const q = plain(question);
  if (/\d{4}-\d{3}/.test(question) || /(^|\s)(و|ب|ل|ال)*(لجنه|مجلس|مشروع|برنامج)\s+\S/.test(q)) return true;
  const after = q.match(/(?:^|\s)اجتماع\s+(\S+)/)?.[1];
  if (after && !/^(ال)?(قادم|جاي|جديد|اليوم|باجر|بكره|غدا|يوم|في|عندي|لي|و|واي|واين|ووين|وفي|بعد)$/.test(after)) return true;
  const before = q.match(/(\S+)\s+(?:committee|board|project|programme|program|meeting)\b/)?.[1];
  return !!before && !/^(the|my|next|this|a|any|first|coming|upcoming|that|which|what)$/.test(before);
}

/** Answers the usual questions straight from the data, in the language of the question, for when the AI is not connected. */
export function quickAnswer(question: string, data: Data, screen: Lang, openId = ""): string {
  const lang: Lang = /[\u0600-\u06ff]/.test(question) ? "ar" : /[a-z]/i.test(question) ? "en" : screen;
  const t = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const v = (x: Txt) => pick(x, lang);
  const q = plain(question);
  const asks = (...stems: string[]) => stems.some((s) => q.includes(plain(s)));
  const meId = data.me.personId;
  const mine = data.meetings.filter((m) => !meId || m.participants.some((p) => p.id === meId));
  const coming = mine.filter((m) => !m.archivedAt && m.date >= today()).sort(byDate);
  const about = named(question, data.meetings);
  const open = data.meetings.find((m) => m.id === openId);
  // The number is kept left to right inside Arabic text.
  const head = (m: Meeting) => `${v(m.title)} \u2066(${m.ref})\u2069`;
  const when = (m: Meeting) => `${fmtDate(m.date, lang)}، ${fmtTime(m.time, lang)} – ${fmtTime(endTime(m.time, m.duration), lang)}`.replace("،", lang === "ar" ? "،" : ",");
  const details = (m: Meeting) => [head(m), `${t("الموعد", "When")}: ${when(m)}`, `${t("المكان", "Where")}: ${place(m, lang)}`].join("\n");
  const list = (rows: string[], none: string) => (rows.length ? rows.map((r) => `• ${r}`).join("\n") : none);
  if (!data.meetings.length) return t("لا يوجد اجتماع يظهر لك حتى الآن.", "There is no meeting you can see yet.");

  if (!about.length && namesOne(question)) {
    return `${t("لا أجد هذا الاجتماع ضمن اجتماعاتك.", "I cannot find that meeting among yours.")}${coming.length ? `\n${t("اجتماعاتك القادمة:", "Your coming meetings:")}\n${list(coming.slice(0, 4).map(head), "")}` : ""}`;
  }

  if (asks("توصي", "recommend", "مهام", "مهمه", "task", "مطلوب مني", "assigned")) {
    const ownOnly = asks("توصياتي", "مني", "علي ", "لي ", "مهامي", "my ", "assigned", "task", "مهام") && !!meId;
    const from = about.length ? about : open && !ownOnly ? [open] : data.meetings;
    const recs = from.flatMap((m) => m.recs.filter((r) => !isBlank(r.text) && (!ownOnly || r.ownerId === meId)).map((r) => ({ m, r }))).sort((a, b) => Number(a.r.status === "done") - Number(b.r.status === "done") || a.r.due.localeCompare(b.r.due));
    const shown = recs.slice(0, 8).map(({ m, r }) => {
      const owner = person(m, r.ownerId);
      return `${v(r.text)}\n  ${[owner && v(owner.name), r.due && `${t("حتى", "due")} ${fmtDate(r.due, lang, "short")}`, recStatusLabels[r.status][lang], isOverdue(r) && t("متأخرة", "overdue"), from.length > 1 && v(m.title)].filter(Boolean).join(" · ")}`;
    });
    const title = ownOnly ? t("التوصيات المسندة إليك:", "Recommendations assigned to you:") : from.length === 1 ? `${t("توصيات", "Recommendations of")} ${head(from[0])}:` : t("التوصيات:", "Recommendations:");
    return `${title}\n${list(shown, t("لا توجد توصيات.", "There are none."))}${recs.length > 8 ? `\n${t(`وغيرها ${recs.length - 8} في صفحة المتابعة.`, `And ${recs.length - 8} more on the Follow-up page.`)}` : ""}`;
  }
  if (asks("اعتماد", "اعتمد", "اوقع", "توقيع", "approve", "approval", "sign")) {
    const waiting = data.meetings.filter((m) => m.reviewAt && !m.archivedAt && approvers(m).some((p) => p.id === meId && !approvalOf(m, p).signature));
    return waiting.length ? `${t("محاضر تنتظر اعتمادك:", "Minutes waiting for your approval:")}\n${list(waiting.map(head), "")}` : t("لا يوجد محضر ينتظر اعتمادك.", "No minutes are waiting for your approval.");
  }
  const ahead = about.filter((m) => coming.includes(m) || (!m.archivedAt && m.date >= today()));
  const target = ahead.length ? ahead : about.length ? about : open ? [open] : coming.slice(0, 1);
  if (about.length > 3) return `${t("أي اجتماع تقصد؟", "Which meeting do you mean?")}\n${list(about.slice(0, 6).map((m) => `${head(m)}، ${fmtDate(m.date, lang, "short")}`), "")}`;
  if (asks("اجتماعاتي", "كل الاجتماعات", "الاجتماعات القادمه", "my meetings", "all meetings", "coming meetings", "upcoming")) {
    return `${t("اجتماعاتك القادمة:", "Your coming meetings:")}\n${list(coming.slice(0, 6).map((m) => `${v(m.title)}: ${when(m)}، ${place(m, lang)}`), t("لا يوجد.", "None."))}`;
  }
  if (!target.length) return t("لا توجد اجتماعات قادمة لك.", "You have no coming meetings.");
  const m = target[0];
  if (asks("محاور", "موضوع", "جدول", "agenda", "topic", "يناقش", "discuss")) return `${t("محاور", "Agenda of")} ${head(m)}:\n${list(m.agenda.map((a) => v(a.title)), t("لم تُضف محاور بعد.", "No topics yet."))}`;
  if (asks("مستند", "ملف", "اوراق", "document", "paper", "file")) return `${t("مستندات", "Documents of")} ${head(m)}:\n${list(m.docs.map((d) => `${v(d.title)}: ${d.ready ? t("جاهز", "ready") : t("قيد التجهيز", "being prepared")}`), t("لا توجد مستندات مطلوبة.", "No documents needed."))}`;
  if (asks("منو", "من هم", "مين", "المشارك", "الاعضاء", "اعضاء", "رئيس", "مقرر", "الحضور", "who", "people", "member", "chair", "attend")) return `${t("المشاركون في", "People in")} ${head(m)}:\n${list(m.participants.map((p) => `${v(p.name)} (${roleLabels[p.role][lang]})`), "")}`;
  if (about.length || open || asks("متي", "وقت", "ساعه", "موعد", "وين", "اين", "مكان", "قاعه", "قادم", "جاي", "اجتماع", "when", "time", "where", "room", "next", "meeting", "hall", "place", "date")) {
    return target.slice(0, 3).map(details).join("\n\n");
  }
  return t("أجيبك عن اجتماعاتك فقط. اسأل مثلاً: متى اجتماعي القادم؟ وين القاعة؟ شنو توصياتي؟ شنو محاور الاجتماع؟", "I answer about your meetings only. Try: When is my next meeting? Which room? What are my recommendations? What is on the agenda?");
}
