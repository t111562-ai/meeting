"use client";

import { MessageSquarePlus } from "lucide-react";
import { useState } from "react";
import { fmtStamp } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { commentLabels } from "@/lib/labels";
import { addComment, answerComment, removeComment, useData } from "@/lib/store";
import type { Comment, Meeting } from "@/lib/types";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Field, Select, TextBox } from "../ui/Fields";
import { Panel } from "../ui/Panel";

const LIMIT = 1000;

function Row({ meeting: m, comment: c }: { meeting: Meeting; comment: Comment }) {
  const { t, tv, lang } = useLang();
  const [reply, setReply] = useState("");
  const topic = m.agenda.find((a) => a.id === c.topicId);
  const open = c.state === "open" && !m.archivedAt;
  const answer = (verdict: "accepted" | "declined") => answerComment(m.id, c.id, verdict, reply.trim());
  return (
    <li className="grid gap-2 py-4 first:pt-0 last:pb-0">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1"><b><bdi>{c.author}</bdi></b><Badge label={commentLabels[c.state]} /><span className="text-sm text-muted">{fmtStamp(c.at, lang)}</span></p>
      {topic && <p className="text-sm text-muted">{t("عن موضوع", "About")}: {tv(topic.title)}</p>}
      <p dir="auto" className="max-w-[70ch] whitespace-pre-line break-words">{tv(c.body)}</p>
      {tv(c.reply) && <p dir="auto" className="max-w-[70ch] whitespace-pre-line break-words rounded-xl bg-ground p-3 text-sm"><b>{t("الرد", "Reply")}:</b> {tv(c.reply)}</p>}
      {open && m.canManage && (
        <div className="grid gap-2">
          <Field label={t("الرد (اختياري)", "Reply (optional)")}><TextBox value={reply} onChange={(v) => setReply(v.slice(0, LIMIT))} /></Field>
          <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => answer("accepted")}>{t("أُخذ بها", "Accept")}</Button><Button variant="outline" onClick={() => answer("declined")}>{t("لم يؤخذ بها", "Do not accept")}</Button></div>
        </div>
      )}
      {open && c.isMine && <Button variant="quiet" className="justify-self-start px-0" onClick={() => removeComment(m.id, c.id)}>{t("سحب الملاحظة", "Take back")}</Button>}
    </li>
  );
}

/** Members remark on the draft here, and those who run the meeting answer. */
export function Comments({ meeting: m }: { meeting: Meeting }) {
  const { t, tv } = useLang();
  const data = useData();
  const [text, setText] = useState("");
  const [topicId, setTopicId] = useState("");
  const me = m.participants.find((p) => p.id === data?.me.personId);
  const list = m.comments ?? [];
  const canAdd = !m.archivedAt && (!!me || m.canManage);
  if (!canAdd && !list.length) return null;
  const send = () => { addComment(m.id, topicId, text.trim(), me ? tv(me.name) : t("أنت", "You")); setText(""); setTopicId(""); };
  return (
    <Panel className="no-print mt-5" title={t("ملاحظات على المسودة", "Comments on the draft")} note={t("يراها المشاركون ومن يدير الاجتماع فقط، ولا تُطبع مع المحضر.", "Only participants and those who run the meeting see them. They are not printed with the minutes.")}>
      {list.length > 0 && <ul className="mb-5 divide-y divide-line">{list.map((c) => <Row key={c.id} meeting={m} comment={c} />)}</ul>}
      {canAdd && (
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (text.trim()) send(); }}>
          {m.agenda.length > 0 && <Field className="sm:max-w-md" label={t("عن أي موضوع؟", "About which topic?")}><Select value={topicId} onChange={setTopicId} options={[{ value: "", text: t("المحضر كله", "The minutes as a whole") }, ...m.agenda.map((a) => ({ value: a.id, text: tv(a.title) }))]} /></Field>}
          <Field label={t("ملاحظتك", "Your comment")}><TextBox rows={2} value={text} onChange={(v) => setText(v.slice(0, LIMIT))} /></Field>
          <Button type="submit" variant="outline" className="justify-self-start" disabled={!text.trim()}><MessageSquarePlus size={18} />{t("إضافة الملاحظة", "Add comment")}</Button>
        </form>
      )}
    </Panel>
  );
}
