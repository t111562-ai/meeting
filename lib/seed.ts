import { addDays, today } from "./format";
import { blankMeeting, toParticipant } from "./meeting";
import type { AgendaItem, Ballot, Content, Doc, KeyDate, Meeting, Participant, Person, Presence, Proposal, Recommendation, Role, Txt } from "./types";

/* Every name, address and organisation here is invented. */

const x = (ar: string, en: string): Txt => ({ ar, en });

const people: Person[] = [
  { id: "p1", name: x("نورة السحابي", "Noura Al-Sahabi"), title: x("مدير الإدارة", "Department Director"), dept: x("إدارة التخطيط", "Planning"), email: "noura@example.com" },
  { id: "p2", name: x("خالد المرجان", "Khaled Al-Marjan"), title: x("رئيس قسم الأنظمة", "Head of Systems"), dept: x("تقنية المعلومات", "Information Technology"), email: "khaled@example.com" },
  { id: "p3", name: x("دلال الياسمين", "Dalal Al-Yasmin"), title: x("مقرر اللجان", "Committee Secretary"), dept: x("الشؤون الإدارية", "Administration"), email: "dalal@example.com" },
  { id: "p4", name: x("فهد السنابل", "Fahad Al-Sanabel"), title: x("محاسب أول", "Senior Accountant"), dept: x("الشؤون المالية", "Finance"), email: "fahad@example.com" },
  { id: "p5", name: x("مريم الغيمة", "Mariam Al-Ghaima"), title: x("مستشار قانوني", "Legal Adviser"), dept: x("الشؤون القانونية", "Legal Affairs"), email: "mariam@example.com" },
  { id: "p6", name: x("يوسف الشراع", "Yousef Al-Shiraa"), title: x("مهندس مشاريع", "Project Engineer"), dept: x("إدارة المشاريع", "Projects"), email: "yousef@example.com" },
  { id: "p7", name: x("هند الواحة", "Hind Al-Waha"), title: x("أخصائي جودة", "Quality Specialist"), dept: x("الجودة", "Quality"), email: "hind@example.com" },
  { id: "p8", name: x("بدر النورس", "Bader Al-Nawras"), title: x("منسق خدمات", "Services Coordinator"), dept: x("خدمة المراجعين", "Visitor Services"), email: "bader@example.com" },
];

/** A made-up pen stroke, different for every number. */
function scribble(n: number) {
  let d = `M40 ${95 + (n % 5) * 5}`;
  for (let i = 1; i <= 7; i++) {
    const cx = 40 + i * 42 - 24;
    const cy = i % 2 ? 25 + ((n * 17 * i) % 40) : 105 + ((n * 13 * i) % 35);
    d += ` Q${cx} ${cy} ${40 + i * 42} ${75 + ((n * 7 * i) % 30) - 15}`;
  }
  return `${d} M70 135 L${280 + (n % 4) * 15} ${122 + (n % 3) * 5}`;
}

function attendee(n: number, role: Role, over: Partial<Participant> = {}): Participant {
  return { ...toParticipant(people[n - 1], role), ...over };
}
function signed(n: number, role: Role, presence: Presence = "present", arrivedAt = "09:55"): Participant {
  const here = presence === "present" || presence === "late";
  return attendee(n, role, { rsvp: here ? "yes" : "no", presence, arrivedAt: here ? arrivedAt : "", signature: here ? scribble(n) : null });
}
const topic = (id: string, title: Txt, minutes: number, presenterId: string, over: Partial<AgendaItem> = {}): AgendaItem => ({
  id, title, minutes, presenterId, discussion: "", outcome: null, ...over,
});
const doc = (id: string, title: Txt, ownerId: string, ready: boolean, required = true): Doc => ({ id, title, ownerId, ready, required, link: "" });
const rec = (id: string, text: Txt, ownerId: string, due: string, status: Recommendation["status"], priority: Recommendation["priority"] = "normal"): Recommendation => ({
  id, text, ownerId, due, status, priority,
});
const idea = (id: string, text: Txt, byId: string, state: Proposal["state"], votes: [string, Ballot][] = []): Proposal => ({
  id, text, byId, state, voting: votes.length > 0, votes: votes.map(([personId, choice]) => ({ personId, choice, via: "organiser" })),
});
const key = (id: string, title: Txt, state: KeyDate["state"], date: string): KeyDate => ({ id, title, state, date });

export function seed(): Content {
  const now = today();
  const d = (n: number) => addDays(now, n);
  const mainHall = { building: x("المبنى الرئيسي، الدور الثاني", "Main Building, second floor"), room: x("قاعة اللؤلؤ", "Pearl Room") };
  const stamp = (n: number) => new Date(`${d(n)}T13:00`).toISOString();
  const invited = (n: number) => [{ kind: "invite" as const, channel: "email" as const, at: stamp(n), rev: 1 }];

  const list: Omit<Meeting, "ref">[] = [
    {
      ...blankMeeting(), id: "safety", title: x("لجنة السلامة المهنية", "Workplace Safety Committee"), type: "committee",
      purpose: x("اعتماد خطة الإخلاء السنوية", "Approve the yearly evacuation plan"), date: d(-200), time: "09:00", duration: 60,
      building: x("مبنى الخدمات", "Services Building"), room: x("قاعة المرساة", "Anchor Room"),
      participants: [signed(7, "chair"), signed(3, "secretary"), signed(6, "member"), signed(8, "member", "absent")],
      agenda: [
        topic("sa1", x("نتائج تجربة الإخلاء", "Evacuation drill results"), 25, "p7", { outcome: "done", discussion: x("تمت التجربة خلال ست دقائق، ولوحظ ازدحام عند المخرج الشرقي.", "The drill took six minutes. The east exit was crowded.") }),
        topic("sa2", x("خطة الإخلاء للعام الجديد", "Evacuation plan for the new year"), 35, "p6", { outcome: "done", discussion: x("اعتُمدت الخطة مع تعديل مسار المخرج الشرقي.", "The plan was approved with a new route for the east exit.") }),
      ],
      recs: [rec("sr1", x("تركيب لوحات إرشادية عند المخرج الشرقي", "Install direction signs at the east exit"), "p6", d(-170), "done")],
      proposals: [idea("sp1", x("تنفيذ تجربة إخلاء ثانية خلال العام", "Hold a second drill during the year"), "p7", "accepted")],
      dates: [key("sd1", x("تجربة الإخلاء القادمة", "Next evacuation drill"), "decided", d(-20))],
      chairSignature: scribble(7), secretarySignature: scribble(3), archivedAt: stamp(-199),
    },
    {
      ...blankMeeting(), id: "service", title: x("تحسين خدمة المراجعين", "Improving Visitor Services"), type: "department",
      purpose: x("تقليل وقت انتظار المراجعين", "Reduce visitor waiting time"), date: d(-48), time: "11:00", duration: 75, ...mainHall,
      participants: [signed(1, "chair"), signed(3, "secretary"), signed(8, "member", "late", "11:12"), signed(7, "member"), signed(4, "member", "excused")],
      agenda: [
        topic("se1", x("قراءة في أوقات الانتظار", "Review of waiting times"), 30, "p8", { outcome: "done", discussion: x("الذروة بين العاشرة والثانية عشرة، والحاجة قائمة لموظف إضافي.", "The peak is between ten and noon. One more staff member is needed.") }),
        topic("se2", x("نظام حجز المواعيد المسبق", "Advance appointment booking"), 45, "p7", { outcome: "continue", discussion: x("عُرض تصوران، وطُلب تقدير التكلفة قبل الاختيار.", "Two options were shown. A cost estimate is needed before choosing.") }),
      ],
      recs: [
        rec("er1", x("إضافة موظف استقبال في ساعات الذروة", "Add a reception employee during peak hours"), "p8", d(-15), "progress", "high"),
        rec("er2", x("إعداد تقدير تكلفة نظام حجز المواعيد", "Prepare a cost estimate for appointment booking"), "p4", d(9), "open"),
      ],
      proposals: [idea("ep1", x("تخصيص نافذة لكبار السن", "Reserve a counter for older visitors"), "p8", "accepted"), idea("ep2", x("تمديد ساعات العمل مساءً", "Extend opening hours into the evening"), "p7", "study")],
      dates: [key("ed1", x("بدء العمل بنافذة كبار السن", "Opening of the counter for older visitors"), "decided", d(14)), key("ed2", x("إطلاق حجز المواعيد", "Launch of appointment booking"), "pending", d(25))],
      chairSignature: scribble(1), secretarySignature: scribble(3), archivedAt: stamp(-47),
    },
    {
      ...blankMeeting(), id: "digital-1", title: x("لجنة التحول الرقمي", "Digital Transformation Committee"), type: "committee",
      purpose: x("تحديد أولويات الخدمات الرقمية", "Set priorities for digital services"), date: d(-21), time: "10:00", duration: 90, ...mainHall,
      participants: [signed(1, "chair"), signed(3, "secretary"), signed(2, "member"), signed(5, "member"), signed(4, "member", "late", "10:15"), signed(6, "member", "excused")],
      agenda: [
        topic("d1", x("حصر الخدمات الورقية", "List of paper-based services"), 30, "p2", { outcome: "done", discussion: x("حُصرت 18 خدمة، منها 7 جاهزة للتحويل.", "18 services were listed. 7 are ready to go digital.") }),
        topic("d2", x("سياسة حفظ البيانات", "Data retention policy"), 35, "p5", { outcome: "continue", discussion: x("نوقشت مدد الحفظ، وبقي تحديد صلاحيات الاطلاع.", "Retention periods were discussed. Access rights are still to be settled.") }),
        topic("d3", x("ميزانية المرحلة الأولى", "Budget for phase one"), 25, "p4", { outcome: "done", discussion: x("وافقت اللجنة على الميزانية المبدئية.", "The committee agreed the initial budget.") }),
      ],
      recs: [
        rec("dr1", x("تحويل أول ثلاث خدمات إلى نماذج رقمية", "Turn the first three services into digital forms"), "p2", d(20), "progress", "high"),
        rec("dr2", x("إعداد مسودة صلاحيات الاطلاع على البيانات", "Draft the data access rights"), "p5", d(2), "progress"),
        rec("dr3", x("مراجعة بنود الميزانية المبدئية", "Review the initial budget lines"), "p4", d(-5), "done"),
      ],
      proposals: [idea("dp1", x("تشكيل فريق دعم للموظفين أثناء التحول", "Form a staff support team during the change"), "p2", "accepted", [["p1", "for"], ["p3", "for"], ["p2", "for"], ["p5", "abstain"], ["p4", "against"]])],
      dates: [key("dd1", x("إطلاق أول ثلاث خدمات", "Launch of the first three services"), "decided", d(30)), key("dd2", x("تدريب الموظفين", "Staff training"), "pending", d(10))],
      nextDate: d(3), chairSignature: scribble(1), secretarySignature: scribble(3), archivedAt: stamp(-20),
    },
    {
      ...blankMeeting(), id: "archive-project", title: x("مشروع أرشفة المستندات", "Document Archiving Project"), type: "project",
      purpose: x("متابعة تقدم المشروع واعتماد المرحلة التالية", "Review progress and approve the next phase"), date: now, time: "10:00", duration: 60,
      mode: "hybrid", building: x("مبنى المشاريع، الدور الأول", "Projects Building, first floor"), room: x("قاعة الشراع", "Sail Room"), link: "https://meet.example.com/archive",
      participants: [
        attendee(6, "chair", { rsvp: "yes", notices: invited(-5), presence: "present", arrivedAt: "09:52", signature: scribble(6) }),
        attendee(3, "secretary", { rsvp: "yes", notices: invited(-5), presence: "present", arrivedAt: "09:48", signature: scribble(3) }),
        attendee(2, "member", { rsvp: "yes", notices: invited(-5) }), attendee(7, "member", { rsvp: "pending", notices: invited(-5) }),
      ],
      agenda: [
        topic("a1", x("نسبة الإنجاز في فهرسة الملفات", "Progress on file indexing"), 20, "p6"),
        topic("a2", x("جودة المسح الضوئي", "Scan quality"), 20, "p7"),
        topic("a3", x("اعتماد المرحلة الثانية", "Approval of phase two"), 20, "p2"),
      ],
      docs: [doc("ad1", x("تقرير الإنجاز الشهري", "Monthly progress report"), "p6", true), doc("ad2", x("عينات من المسح الضوئي", "Scan samples"), "p7", true, false)],
    },
    {
      ...blankMeeting(), id: "digital-2", title: x("لجنة التحول الرقمي", "Digital Transformation Committee"), type: "committee",
      purpose: x("استكمال سياسة حفظ البيانات ومتابعة إطلاق الخدمات", "Finish the data retention policy and follow the service launch"), date: d(3), time: "10:00", duration: 90, ...mainHall,
      participants: [
        attendee(1, "chair", { rsvp: "yes", notices: invited(-2) }), attendee(3, "secretary", { rsvp: "yes", notices: invited(-2) }),
        attendee(2, "member", { rsvp: "yes", notices: invited(-2) }), attendee(5, "member", { notices: invited(-2) }),
        attendee(4, "member", { rsvp: "no", notices: invited(-2) }), attendee(6, "member"),
      ],
      agenda: [
        topic("e1", x("سياسة حفظ البيانات", "Data retention policy"), 30, "p5", { carriedFrom: { meetingId: "digital-1", itemId: "d2" } }),
        topic("e2", x("تقدم الخدمات الثلاث الأولى", "Progress on the first three services"), 25, "p2"),
        topic("e3", x("خطة تدريب الموظفين", "Staff training plan"), 20, "p1"),
        topic("e4", x("ما يستجد من أعمال", "Any other business"), 15, "p1"),
      ],
      docs: [doc("ed1", x("مسودة سياسة حفظ البيانات", "Draft data retention policy"), "p5", true), doc("ed2", x("تقرير تقدم الخدمات", "Service progress report"), "p2", false), doc("ed3", x("جدول التدريب المقترح", "Proposed training schedule"), "p1", false, false)],
    },
    {
      ...blankMeeting(), id: "board", title: x("الاجتماع الدوري لمجلس الإدارة", "Regular Board Meeting"), type: "board",
      purpose: x("مراجعة الأداء واعتماد خطة الفترة القادمة", "Review performance and approve the coming plan"), date: d(12), time: "12:30", duration: 120,
      building: x("المبنى الرئيسي، الدور الخامس", "Main Building, fifth floor"), room: x("قاعة المجلس", "Board Room"),
      participants: [attendee(1, "chair"), attendee(3, "secretary"), attendee(4, "member"), attendee(5, "member"), attendee(7, "guest")],
      agenda: [
        topic("b1", x("التقرير المالي", "Financial report"), 40, "p4"), topic("b2", x("مؤشرات الجودة", "Quality indicators"), 30, "p7"),
        topic("b3", x("خطة الفترة القادمة", "Plan for the coming period"), 40, "p1"),
      ],
      docs: [doc("bd1", x("التقرير المالي الختامي", "Final financial report"), "p4", false), doc("bd2", x("مسودة الخطة", "Draft plan"), "p1", true)],
    },
  ];

  const count: Record<string, number> = {};
  const meetings = list.map((m): Meeting => {
    const year = m.date.slice(0, 4);
    count[year] = (count[year] ?? 0) + 1;
    return { ...m, ref: `${year}-${String(count[year]).padStart(3, "0")}` };
  });
  return { meetings, people };
}
