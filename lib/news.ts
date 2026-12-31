import { commentLabels, recStatusLabels, rsvpLabels, type Label, type Tone } from "./labels";
import type { News } from "./types";

type Words = { ar: string; en: string };
const same = (v: string): Words => ({ ar: v, en: v });

/** What a notification says, the line under it, and the page it opens. */
export function newsText(n: News): { title: Words; note: Words | null; href: string; tone: Tone } {
  const page = n.meetingId ? `/meetings/${n.meetingId}` : "/";
  const minutes = n.meetingId ? `${page}?tab=minutes` : "/";
  const [code, ...rest] = n.detail.split("\n");
  const more = rest.join("\n");
  const detail = n.detail ? same(n.detail) : null;
  switch (n.kind) {
    case "invited": return { title: { ar: "دعوة إلى اجتماع", en: "You are invited to a meeting" }, note: null, href: page, tone: "indigo" };
    case "changed": return { title: { ar: "تغيّر موعد الاجتماع أو مكانه", en: "The meeting's time or place changed" }, note: null, href: page, tone: "saffron" };
    case "cancelled": return { title: { ar: "أُلغي الاجتماع", en: "Meeting cancelled" }, note: detail, href: "/meetings", tone: "madder" };
    case "reminder": return { title: { ar: "تذكير بموعد الاجتماع", en: "Meeting reminder" }, note: null, href: page, tone: "saffron" };
    case "replied": {
      const l: Label | undefined = rsvpLabels[code as keyof typeof rsvpLabels];
      return { title: { ar: `رد ${n.actor}: ${l?.ar ?? code}`, en: `${n.actor} replied: ${l?.en ?? code}` }, note: more ? same(more) : null, href: n.meetingId ? `${page}?tab=invite` : "/", tone: l?.tone ?? "stone" };
    }
    case "review": return { title: { ar: "محضر جاهز لاعتمادك", en: "Minutes are ready for your approval" }, note: null, href: minutes, tone: "brand" };
    case "approved": return { title: { ar: `اعتماد المحضر بتوقيع ${n.detail || n.actor}`, en: `Minutes signed by ${n.detail || n.actor}` }, note: null, href: minutes, tone: "palm" };
    case "changes": return { title: { ar: `طلب تعديل المحضر من ${n.actor}`, en: `${n.actor} asks for changes to the minutes` }, note: detail, href: minutes, tone: "saffron" };
    case "comment": return { title: { ar: `ملاحظة على المحضر من ${n.actor}`, en: `${n.actor} commented on the minutes` }, note: detail, href: minutes, tone: "saffron" };
    case "answered": {
      const l: Label | undefined = commentLabels[code as keyof typeof commentLabels];
      return { title: { ar: `الرد على ملاحظتك: ${l?.ar ?? code}`, en: `Your comment was answered: ${l?.en ?? code}` }, note: more ? same(more) : null, href: minutes, tone: l?.tone ?? "stone" };
    }
    case "archived": return { title: { ar: "تمت الموافقة على المحضر واعتماده", en: "The minutes are approved and final" }, note: null, href: page, tone: "palm" };
    case "task": return { title: { ar: "توصية مسندة إليك", en: "A recommendation is assigned to you" }, note: detail, href: "/follow-up", tone: "indigo" };
    case "progress": {
      const l: Label | undefined = recStatusLabels[code as keyof typeof recStatusLabels];
      return { title: { ar: `توصية حدّثها ${n.actor}: ${l?.ar ?? code}`, en: `${n.actor} updated a recommendation: ${l?.en ?? code}` }, note: more ? same(more) : null, href: "/follow-up", tone: l?.tone ?? "stone" };
    }
    case "unsign_ask": return { title: { ar: `طلب إزالة توقيع من ${n.actor}`, en: `${n.actor} asks to remove a signature` }, note: detail, href: "/", tone: "madder" };
    case "unsign_yes": return { title: { ar: "وافق مسؤول الموقع على إزالة التوقيع", en: "A site admin agreed to remove the signature" }, note: detail, href: page, tone: "palm" };
    case "unsign_no": return { title: { ar: "رفض مسؤول الموقع إزالة التوقيع", en: "A site admin refused to remove the signature" }, note: detail, href: page, tone: "madder" };
    case "unsigned": return { title: { ar: "أُزيل توقيعك بموافقة مسؤول الموقع", en: "Your signature was removed with a site admin's approval" }, note: detail, href: page, tone: "madder" };
  }
}
