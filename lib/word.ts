import { AlignmentType, BorderStyle, Document, HeadingLevel, ImageRun, Packer, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, VerticalAlign, WidthType } from "docx";
import { fmtDate, fmtDuration, fmtStamp, fmtTime, endTime } from "./format";
import { pick } from "./pick";
import { ballotLabels, dateLabels, outcomeLabels, presenceLabels, priorityLabels, proposalLabels, quorumLabels, recStatusLabels, roleLabels, viaLabels, type Label } from "./labels";
import { approvers, isBlank, person, quorum, tally, unfinished } from "./meeting";
import { place } from "./message";
import type { Ballot, Lang, Meeting, Proposal, Recommendation, Txt, Via } from "./types";

type Picture = Uint8Array | null;
export interface Pictures { logo: Picture; signature: (path: string) => Promise<Picture> }

/** The minutes as a Word document people can edit. */
export async function minutesDocument(m: Meeting, lang: Lang, pictures: Pictures) {
  const ar = lang === "ar";
  const t = (a: string, e: string) => (ar ? a : e);
  const tv = (v: Txt) => pick(v, lang);
  const word = (l: Label) => l[lang];
  const comma = t("، ", ", ");
  // Arabic words read right to left even inside an English document, and the other way round.
  const run = (text: string, bold = false, color?: string, size?: number) => new TextRun({ text, bold, color, size, rightToLeft: /[\u0600-\u06ff]/.test(text) || (ar && !/[a-z]/i.test(text)) });
  const line = (...children: (TextRun | ImageRun)[]) => new Paragraph({ bidirectional: ar, alignment: AlignmentType.START, spacing: { after: 80 }, children });
  const text = (value: string, bold = false) => value.split("\n").map((x) => line(run(x, bold)));
  const fact = (label: string, value: string) => line(run(`${label}: `, true), run(value));
  const title = (value: string) => new Paragraph({
    bidirectional: ar, alignment: AlignmentType.START, heading: HeadingLevel.HEADING_2, keepNext: true, spacing: { before: 320, after: 120 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: "C6A16D", space: 2 } }, children: [run(value, true, "33383D", 28)],
  });
  const who = (id: string) => { const p = person(m, id); return p ? tv(p.name) : t("غير محدد", "Not set"); };
  const signed = async (value: string | null, via?: Via | null, at?: string | null) => {
    const time = value && at ? [line(run(fmtStamp(at, lang), false, "5A6168", 16))] : [];
    if (!value) return [line()];
    if (value === "paper") return [line(run(word(viaLabels.paper))), ...time];
    const data = await pictures.signature(value);
    return [line(...(data ? [new ImageRun({ type: "png", data, transformation: { width: 100, height: 40 } })] : [])), ...(via ? [line(run(word(viaLabels[via]), false, "5A6168", 16))] : []), ...time];
  };
  const cell = (children: Paragraph[], head = false) => new TableCell({
    children, verticalAlign: VerticalAlign.CENTER, margins: { top: 60, bottom: 60, left: 90, right: 90 }, ...(head ? { shading: { type: ShadingType.CLEAR, fill: "33383D", color: "auto" } } : {}),
  });
  const row = (cells: TableCell[], tableHeader = false) => new TableRow({ children: cells, tableHeader, cantSplit: true });
  const vote = (item: Recommendation | Proposal) => {
    if (!item.voting) return [];
    const r = tally(m, item);
    return (["for", "against", "abstain"] as Ballot[]).filter((k) => r[k].length).map((k) => fact(`${word(ballotLabels[k])} ${r[k].length}`, r[k].map((p) => tv(p.name)).join(comma)));
  };

  const people = await Promise.all(m.participants.map(async (p, i) => row([
    cell([line(run(String(i + 1)))]), cell([line(run(tv(p.name), true))]), cell([line(run([tv(p.title), tv(p.dept)].filter(Boolean).join(comma)))]),
    cell([line(run(word(roleLabels[p.role])))]), cell([line(run([p.presence && word(presenceLabels[p.presence]), p.arrivedAt && fmtTime(p.arrivedAt, lang)].filter(Boolean).join(" ")))]),
    cell(await signed(p.signature, p.signedVia, p.signedAt)),
  ])));
  const heads = ["#", t("الاسم", "Name"), t("المسمى والإدارة", "Title and department"), t("الصفة", "Role"), t("الحضور", "Attendance"), t("التوقيع", "Signature")];
  const q = quorum(m);
  const continued = m.agenda.filter(unfinished);
  const chair = m.participants.find((p) => p.role === "chair");
  const secretary = m.participants.find((p) => p.role === "secretary");
  const cells = await Promise.all(approvers(m).filter((p) => p.minutesSignature).map(async (p) => cell([fact(t("اعتماد عضو", "Approved by member"), tv(p.name)), ...await signed(p.minutesSignature ?? null, null, p.minutesAt)])));
  const members = cells.flatMap((c, i) => (i % 2 ? [] : [row([c, cells[i + 1] ?? cell([line()])])]));
  const widths = [500, 2000, 2600, 1400, 1500, 1900];

  const children = [
    ...(pictures.logo ? [line(new ImageRun({ type: "png", data: pictures.logo, transformation: { width: 107, height: 96 } }))] : []),
    line(run(`${m.archivedAt ? t("محضر اجتماع", "Minutes of meeting") : t("مسودة محضر لم تُعتمد بعد", "Draft minutes, not approved yet")} `, true, "5A6168"), new TextRun({ text: m.ref, bold: true, color: "5A6168", rightToLeft: false }), ...(m.isPrivate ? [run(t(" · سري", " · Private"), true, "5A6168")] : [])),
    new Paragraph({ bidirectional: ar, alignment: AlignmentType.START, heading: HeadingLevel.HEADING_1, spacing: { after: 120 }, children: [run(tv(m.title), true, "1F2327", 40)] }),
    ...(isBlank(m.purpose) ? [] : text(tv(m.purpose))),
    fact(t("التاريخ", "Date"), fmtDate(m.date, lang)),
    fact(t("الوقت", "Time"), `${fmtTime(m.time, lang)} - ${fmtTime(endTime(m.time, m.duration), lang)} (${fmtDuration(m.duration, lang)})`),
    fact(t("المكان", "Location"), place(m, lang)),
    ...(m.mode !== "inPerson" && m.link ? [fact(t("رابط الحضور عن بُعد", "Join online"), m.link)] : []),
    title(t("الحضور والتوقيعات", "Attendance and signatures")),
    ...(m.quorum === "none" ? [] : [fact(q.met ? t("اكتمل النصاب", "There was a quorum") : t("لم يكتمل النصاب", "There was no quorum"), t(`حضر ${q.here} من ${q.members}، والمطلوب ${q.need} (${quorumLabels[m.quorum].ar})`, `${q.here} of ${q.members} members present, ${q.need} needed (${quorumLabels[m.quorum].en.toLowerCase()})`))]),
    new Table({ visuallyRightToLeft: ar, width: { size: 100, type: WidthType.PERCENTAGE }, columnWidths: widths, rows: [row(heads.map((h) => cell([line(run(h, true, "FFFFFF"))], true)), true), ...people] }),
    title(t("الموضوعات التي نوقشت", "Topics discussed")),
    ...m.agenda.flatMap((a, i) => [line(run(`${i + 1}. ${tv(a.title)}`, true), ...(a.outcome ? [run(` (${word(outcomeLabels[a.outcome])})`)] : [])), ...(isBlank(a.discussion) ? [] : text(tv(a.discussion)))]),
    ...(m.recs.length ? [title(t("التوصيات", "Recommendations"))] : []),
    ...m.recs.flatMap((r, i) => [line(run(`${i + 1}. ${tv(r.text)}`, true)), line(run([who(r.ownerId), `${t("حتى", "Due")} ${fmtDate(r.due, lang, "short")}`, word(recStatusLabels[r.status]), r.priority === "high" && word(priorityLabels.high)].filter(Boolean).join(" · "))), ...vote(r)]),
    ...(m.proposals.length ? [title(t("المقترحات", "Proposals"))] : []),
    ...m.proposals.flatMap((p, i) => [line(run(`${i + 1}. ${tv(p.text)}`, true)), line(run([p.byId && who(p.byId), word(proposalLabels[p.state])].filter(Boolean).join(" · "))), ...vote(p)]),
    ...(m.dates.length ? [title(t("التواريخ", "Dates"))] : []),
    ...m.dates.map((d) => fact(tv(d.title), [word(dateLabels[d.state]), d.date && fmtDate(d.date, lang, "short")].filter(Boolean).join(" · "))),
    ...(continued.length || m.nextDate ? [title(t("الاجتماع القادم", "Next meeting"))] : []),
    ...(m.nextDate ? [line(run(fmtDate(m.nextDate, lang)))] : []),
    ...(continued.length ? [fact(t("موضوعات تُستكمل", "Topics to continue"), continued.map((a) => tv(a.title)).join(comma))] : []),
    ...(isBlank(m.notes) ? [] : [title(t("ملاحظات", "Notes")), ...text(tv(m.notes))]),
    title(t("الاعتماد", "Approval")),
    new Table({
      visuallyRightToLeft: ar, width: { size: 100, type: WidthType.PERCENTAGE }, columnWidths: [4950, 4950],
      rows: [row([
        cell([fact(t("رئيس الاجتماع", "Chair"), chair ? tv(chair.name) : ""), ...await signed(m.chairSignature, m.chairSignedVia, m.chairSignedAt)]),
        cell([fact(t("مقرر الاجتماع", "Secretary"), secretary ? tv(secretary.name) : ""), ...await signed(m.secretarySignature, m.secretarySignedVia, m.secretarySignedAt)]),
      ]), ...members],
    }),
    ...(m.archivedAt ? [line(run(`${t("تاريخ الأرشفة", "Archived")}: ${fmtStamp(m.archivedAt, lang)}`, false, "5A6168"))] : []),
  ];
  return new Document({
    creator: "Mahdar", title: `${tv(m.title)} (${m.ref})`, styles: { default: { document: { run: { font: "Arial", size: 22 } } } },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1000, bottom: 1000, left: 1000, right: 1000 } } }, children }],
  });
}

/** Draws a signature's path as a picture, because Word cannot read the path itself. */
async function drawSignature(path: string): Promise<Picture> {
  const canvas = document.createElement("canvas");
  canvas.width = 400;
  canvas.height = 160;
  const pen = canvas.getContext("2d");
  if (!pen) return null;
  Object.assign(pen, { strokeStyle: "#28477a", lineWidth: 5, lineCap: "round", lineJoin: "round" });
  pen.stroke(new Path2D(path));
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  return blob && new Uint8Array(await blob.arrayBuffer());
}
export async function minutesFile(m: Meeting, lang: Lang) {
  const logo = await fetch("/logo.png").then((r) => (r.ok ? r.arrayBuffer() : null));
  return Packer.toBlob(await minutesDocument(m, lang, { logo: logo && new Uint8Array(logo), signature: drawSignature }));
}
