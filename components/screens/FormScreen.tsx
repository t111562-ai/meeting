"use client";

import { useLang } from "@/lib/i18n";
import { blankMeeting, copyMeeting, followUpMeeting, minutesSigned } from "@/lib/meeting";
import { MeetingForm } from "../forms/MeetingForm";
import { WithData } from "../layout/WithData";
import { LinkButton } from "../ui/Button";
import { Empty, PageTitle } from "../ui/Panel";

/** Creates a meeting, continues from an earlier one, or edits an open one. */
export function FormScreen({ editId, fromId, copyId }: { editId?: string; fromId?: string; copyId?: string }) {
  const { t, tv } = useLang();
  return (
    <WithData>
      {(data) => {
        const editing = editId ? data.meetings.find((m) => m.id === editId) : undefined;
        const prev = fromId ? data.meetings.find((m) => m.id === fromId) : undefined;
        const source = copyId ? data.meetings.find((m) => m.id === copyId) : undefined;
        if (!data.me.canWrite) return <Empty action={<LinkButton href="/meetings">{t("كل الاجتماعات", "All meetings")}</LinkButton>}>{t("إنشاء الاجتماعات وتعديلها للمدير ومسؤول الموقع فقط.", "Only managers and site admins create and edit meetings.")}</Empty>;
        if (editing && minutesSigned(editing)) return <Empty action={<LinkButton href={`/meetings/${editing.id}?tab=minutes`}>{t("فتح المحضر", "Open the minutes")}</LinkButton>}>{t("المحضر موقّع، فالاجتماع مقفل. تُزال التواقيع بموافقة مسؤول الموقع قبل التعديل.", "The minutes are signed, so the meeting is locked. A site admin must agree to remove the signatures first.")}</Empty>;
        if (editId && (!editing || editing.archivedAt || !editing.canManage)) return <Empty action={<LinkButton href="/meetings">{t("كل الاجتماعات", "All meetings")}</LinkButton>}>{t("لا يمكن تعديل هذا الاجتماع.", "This meeting cannot be edited.")}</Empty>;
        return (
          <>
            <PageTitle
              title={editing ? t("تعديل الاجتماع", "Edit meeting") : t("اجتماع جديد", "New meeting")}
              note={prev ? t(`استكمال لاجتماع ${tv(prev.title)} (${prev.ref})`, `Continues ${tv(prev.title)} (${prev.ref})`) : source ? t(`نسخة من ${tv(source.title)} (${source.ref})`, `Copied from ${tv(source.title)} (${source.ref})`) : editing ? t("عند تغيير الموعد أو المكان يصل إشعار داخل الموقع لمن له حساب، وتُبلغ الباقين من الدعوات.", "If the time or place changes, people with an account are notified on the site. Tell the others from Invitations.") : undefined}
            />
            <MeetingForm key={editId ?? fromId ?? copyId ?? "new"} data={data} initial={editing ?? (prev ? followUpMeeting(prev, data) : source ? copyMeeting(source) : blankMeeting())} />
          </>
        );
      }}
    </WithData>
  );
}
