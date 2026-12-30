import { Packer } from "docx";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { accountMessages } from "@/components/account/messages";
import { cleanPhone, validPhone } from "@/lib/account-rules";
import { fromMeeting, toData } from "@/lib/db-map";
import { addDays, endTime, fmtDuration, monthDays, today } from "@/lib/format";
import { minutesDocument } from "@/lib/word";
import { isData } from "@/lib/import";
import { closingGaps, conflicts, copyMeeting, followUpMeeting, hiddenClash, nextRef, openTopics, quorum, repeatDates, tally } from "@/lib/meeting";
import { calendarFile, mailLink, noticeBody } from "@/lib/message";
import { problemText } from "@/lib/problems";
import { report } from "@/lib/report";
import { seed } from "@/lib/seed";

const sample = seed();
const by = (id: string) => sample.meetings.find((m) => m.id === id)!;

describe("repeating meetings", () => {
  it("steps by week, two weeks or month", () => {
    expect(repeatDates("2026-03-01", "once", 5)).toEqual(["2026-03-01"]);
    expect(repeatDates("2026-02-25", "weekly", 3)).toEqual(["2026-02-25", "2026-03-04", "2026-03-11"]);
    expect(repeatDates("2026-12-25", "biweekly", 2)).toEqual(["2026-12-25", "2027-01-08"]);
  });
  it("uses the last day of a shorter month, then returns to the chosen day", () => {
    expect(repeatDates("2027-12-31", "monthly", 4)).toEqual(["2027-12-31", "2028-01-31", "2028-02-29", "2028-03-31"]);
  });
  it("copies people and topics but nothing that happened", () => {
    const copy = copyMeeting(by("digital-1"));
    expect(copy).toMatchObject({ id: "", version: 0, archivedAt: null, chairSignature: null, recs: [] });
    expect(copy.participants).toHaveLength(6);
    expect(copy.participants.every((p) => !p.signature && !p.presence && p.rsvp === "pending")).toBe(true);
    expect(copy.agenda.every((a) => !a.outcome && !a.discussion)).toBe(true);
    expect(copy.agenda[0].id).not.toBe(by("digital-1").agenda[0].id);
  });
});

describe("meetings", () => {
  it("finds room and people clashes only when times overlap", () => {
    const a = { ...by("board"), id: "a" };
    expect(conflicts(a, sample.meetings)[0]).toMatchObject({ room: true });
    expect(conflicts({ ...a, time: "14:30" }, sample.meetings)).toEqual([]);
  });
  it("offers unfinished topics once", () => {
    expect(openTopics(sample).map((x) => x.item.id)).toEqual(["se2"]);
    expect(followUpMeeting(by("service"), sample).agenda[0].carriedFrom).toEqual({ meetingId: "service", itemId: "se2" });
  });
  it("numbers meetings by year", () => {
    expect(nextRef([], "2026-05-01")).toBe("2026-001");
    expect(nextRef([{ ...by("board"), ref: "2026-009" }], "2026-05-01")).toBe("2026-010");
  });
  it("lists what blocks archiving", () => {
    expect(closingGaps(by("digital-1"))).toEqual([]);
    expect(closingGaps(by("archive-project")).length).toBeGreaterThan(2);
  });
  it("survives a trip to the database shape and back", () => {
    const m = by("digital-1");
    const row = fromMeeting(m);
    const back = toData({ people: [], me: {}, meetings: [{ ...row.meeting, version: 1, participants: row.participants, agenda_items: row.agenda_items, documents: row.documents, decisions: row.decisions }] }).meetings[0];
    expect(back.participants.map((p) => p.signature)).toEqual(m.participants.map((p) => p.signature));
    expect(back.recs.map((r) => [r.id, r.due, r.status])).toEqual(m.recs.map((r) => [r.id, r.due, r.status]));
  });
});

describe("hidden bookings", () => {
  it("warn only about the same room at the same time", () => {
    const m = { ...by("board") };
    const b = { date: m.date, time: m.time, duration: 30, building: "المبنى الرئيسي، الدور الخامس", room: "قاعة المجلس" };
    expect(hiddenClash(m, [b])).toBe(true);
    expect(hiddenClash({ ...m, mode: "online" }, [b])).toBe(false);
    expect(hiddenClash(m, [{ ...b, room: "x" }])).toBe(false);
    expect(hiddenClash(m, [{ ...b, date: addDays(m.date, 1) }])).toBe(false);
  });
  it("copies stay private", () => {
    const secret = { ...by("digital-1"), isPrivate: true };
    expect([copyMeeting(secret).isPrivate, followUpMeeting(secret, sample).isPrivate]).toEqual([true, true]);
  });
});

describe("report", () => {
  it("counts a period", () => {
    const r = report(sample, addDays(today(), -60), today());
    expect(r.held.map((m) => m.id).sort()).toEqual(["digital-1", "service"]);
    expect(r.attendance).toBe(Math.round((9 / 11) * 100));
    expect(r.recs).toMatchObject({ all: 5, done: 1 });
    expect(r.recs.overdue.map((x) => x.rec.id)).toEqual(["er1"]);
    expect(r.postponed).toMatchObject([{ times: 1 }]);
  });
  it("is empty without meetings", () => {
    expect(report({ meetings: [] }, "2026-01-01", "2026-12-31")).toMatchObject({ attendance: null, hours: 0, people: [] });
  });
});

describe("notices", () => {
  it("writes both languages", () => {
    expect(noticeBody(by("board"), "invite", "ar")).toContain("قاعة المجلس");
    expect(noticeBody(by("board"), "invite", "en")).toContain("Board Room");
    expect(mailLink(by("board"), ["a@example.com"], "invite", "ar").href).toMatch(/^mailto:\?bcc=a%40example\.com/);
  });
  it("makes a calendar file with short lines", () => {
    const file = calendarFile(by("board"), "ar");
    expect(file).toMatch(/^BEGIN:VCALENDAR\r\n/);
    expect(file.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });
});

describe("text and numbers", () => {
  it("accepts Arabic digits in phone numbers", () => {
    expect(cleanPhone("٠٠٠٠ ٠٠-٠٠")).toBe("00000000");
    expect([validPhone("00000000"), validPhone("123"), validPhone("abcdefgh")]).toEqual([true, false, false]);
  });
  it("formats time across midnight and Arabic durations", () => {
    expect(endTime("23:30", 60)).toBe("00:30");
    expect(fmtDuration(120, "ar")).toBe("ساعتان");
    expect(fmtDuration(90, "en")).toBe("1 h 30 min");
  });
  it("has every message in both languages", () => {
    for (const m of [...Object.values(problemText), ...Object.values(accountMessages)]) expect(m.ar && m.en).toBeTruthy();
  });
  it("recognises a backup file", () => {
    expect(isData(JSON.parse(JSON.stringify(sample)))).toBe(true);
    for (const bad of [null, {}, [], { meetings: [{}], people: [] }]) expect(isData(bad)).toBe(false);
  });
});

describe("quorum and votes", () => {
  const m = by("digital-1");
  it("needs more than half, or two thirds, of the members", () => {
    expect(quorum(m)).toEqual({ members: 6, here: 5, need: 4, met: true });
    const some = (n: number, rule: "majority" | "two_thirds") => quorum({ ...m, quorum: rule, participants: m.participants.map((p, i) => ({ ...p, presence: i < n ? "present" as const : "absent" as const })) }).met;
    expect([some(3, "majority"), some(4, "majority"), some(3, "two_thirds"), some(4, "two_thirds")]).toEqual([false, true, false, true]);
    expect(quorum({ ...m, quorum: "none", participants: [] }).met).toBe(true);
  });
  it("counts votes and names who is missing", () => {
    const r = tally(m, m.proposals[0]);
    expect([r.for.length, r.against.length, r.abstain.length, r.missing.length]).toEqual([3, 1, 1, 0]);
    const open = { ...m, proposals: [{ ...m.proposals[0], votes: m.proposals[0].votes!.slice(1) }] };
    expect(closingGaps(open).map((g) => g.tab)).toEqual(["minutes"]);
    expect(closingGaps({ ...m, participants: m.participants.map((p, i) => (i > 2 ? { ...p, presence: "absent" as const, signature: null } : p)) }).map((g) => g.tab)).toEqual(["attendance"]);
  });
  it("starts a copy without votes", () => expect(copyMeeting(m).proposals).toEqual([]));
});

describe("month view", () => {
  it("covers whole weeks from Sunday", () => {
    const days = monthDays("2027-02");
    expect([days.length, days[0], days.at(-1)]).toEqual([35, "2027-01-31", "2027-03-06"]);
    expect(monthDays("2026-02")).toHaveLength(28);
  });
});

describe("Word file", () => {
  it.each(["ar", "en"] as const)("holds the minutes, votes and signatures in %s", async (lang) => {
    const png = new Uint8Array(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
    const zip = unzipSync(new Uint8Array(await Packer.toBuffer(await minutesDocument(by("digital-1"), lang, { logo: png, signature: async () => png }))));
    const xml = strFromU8(zip["word/document.xml"]);
    expect(xml).toContain(lang === "ar" ? "سياسة حفظ البيانات" : "Data retention policy");
    expect(xml).toContain(lang === "ar" ? "متحفظ 1" : "Abstained 1");
    expect(xml.includes("<w:bidiVisual/>")).toBe(lang === "ar");
    expect((xml.match(/<w:drawing>/g) ?? []).length).toBe(8);
  });
});
