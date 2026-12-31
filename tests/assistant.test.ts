import { describe, expect, it } from "vitest";
import { facts, quickAnswer } from "@/lib/assistant";
import { addDays, today } from "@/lib/format";
import { blankMeeting, toParticipant } from "@/lib/meeting";
import type { Data, Meeting } from "@/lib/types";

const me = toParticipant({ id: "me", name: "خالد المرجان", title: "", dept: "", email: "private@example.com" });
const boss = toParticipant({ id: "boss", name: "نورة السحابي", title: "", dept: "", email: "" }, "chair");
const meeting = (over: Partial<Meeting>): Meeting => ({ ...blankMeeting(), participants: [boss, me], building: "المبنى الرئيسي", room: "قاعة اللؤلؤ", ...over });
const data: Data = {
  people: [], bookings: [], notices: [], requests: [], me: { personId: "me", isAdmin: false, canWrite: false },
  meetings: [
    meeting({ id: "a", ref: "2026-001", title: "لجنة السلامة المهنية", date: addDays(today(), 2), time: "09:00", agenda: [{ id: "t", title: "خطة الإخلاء", minutes: 10, presenterId: "", discussion: "", outcome: null }] }),
    meeting({ id: "b", ref: "2026-002", title: "برنامج أرشفة المستندات", date: addDays(today(), 9), time: "13:30", room: "قاعة المرجان" }),
    meeting({
      id: "c", ref: "2026-003", title: "تطوير الخدمات", date: addDays(today(), -30), archivedAt: "2026-01-01T00:00:00Z", chairSignature: "M1 1L2 2SECRET",
      recs: [{ id: "r1", text: "تحديث الدليل", ownerId: "me", due: addDays(today(), -1), priority: "normal", status: "open" }, { id: "r2", text: "تجهيز القاعة", ownerId: "boss", due: addDays(today(), 5), priority: "normal", status: "open" }],
    }),
  ],
};

describe("answers without AI", () => {
  it("give the next meeting's time and room", () => {
    for (const q of ["متى اجتماعي القادم وفي أي قاعة؟", "وين الاجتماع الجاي"]) expect(quickAnswer(q, data, "ar")).toMatch(/السلامة المهنية[\s\S]*9:00[\s\S]*قاعة اللؤلؤ/);
    expect(quickAnswer("When is my next meeting?", data, "en")).toMatch(/When: [\s\S]*9:00[\s\S]*Where/);
  });
  it("find the meeting or programme that was named", () => {
    expect(quickAnswer("متى برنامج الأرشفة", data, "ar")).toContain("قاعة المرجان");
    expect(quickAnswer("2026-002", data, "en")).toContain("1:30");
  });
  it("never answer about another meeting when the named one is not theirs", () => {
    for (const q of ["متى اجتماع مجلس الإدارة؟", "شنو توصيات لجنة الميزانية", "When is the budget committee?"]) {
      const a = quickAnswer(q, data, "ar");
      expect(a).toMatch(/لا أجد هذا الاجتماع|cannot find that meeting/);
      expect(a).not.toContain("9:00");
    }
  });
  it("follow the language of the question, not of the screen", () => {
    expect(quickAnswer("When is my next meeting?", data, "ar")).toContain("When: ");
    expect(quickAnswer("متى اجتماعي القادم", data, "en")).toContain("الموعد: ");
  });
  it("list recommendations, all of them or only mine", () => {
    expect(quickAnswer("شنو التوصيات", data, "ar")).toMatch(/تحديث الدليل[\s\S]*تجهيز القاعة/);
    const mine = quickAnswer("ما التوصيات المسندة إليّ؟ شنو المطلوب مني", data, "ar");
    expect(mine).toContain("متأخرة");
    expect(mine).not.toContain("تجهيز القاعة");
    expect(quickAnswer("Which recommendations are assigned to me?", data, "en")).not.toContain("تجهيز القاعة");
  });
  it("use the meeting that is open, and admit what they do not know", () => {
    expect(quickAnswer("ما التوصيات؟", data, "ar", "a")).toContain("لا توجد توصيات");
    expect(quickAnswer("ما محاور الاجتماع القادم؟", data, "ar")).toContain("خطة الإخلاء");
    expect(quickAnswer("كم سعر الذهب", data, "ar")).toContain("اجتماعاتك فقط");
    expect(quickAnswer("متى", { ...data, meetings: [] }, "ar")).toContain("لا يوجد اجتماع");
  });
});

it("never hands signatures or addresses to the AI", () => {
  const text = facts(data);
  expect(text).toContain("قاعة اللؤلؤ");
  expect(text).not.toMatch(/SECRET|private@example/);
});
