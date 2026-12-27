"use client";

import { useLang } from "@/lib/i18n";
import { blankMeeting, followUpMeeting } from "@/lib/meeting";
import { MeetingForm } from "../forms/MeetingForm";
import { WithData } from "../layout/WithData";
import { LinkButton } from "../ui/Button";
import { Empty, PageTitle } from "../ui/Panel";

/** Creates a meeting, continues from an earlier one, or edits an open one. */
export function FormScreen({ editId, fromId }: { editId?: string; fromId?: string }) {
  const { t, tv } = useLang();
  return (
    <WithData>
      {(data) => {
        const editing = editId ? data.meetings.find((m) => m.id === editId) : undefined;
        const prev = fromId ? data.meetings.find((m) => m.id === fromId) : undefined;
        if (editId && (!editing || editing.archivedAt)) return <Empty action={<LinkButton href="/meetings">{t("كل الاجتماعات", "All meetings")}</LinkButton>}>{t("لا يمكن تعديل هذا الاجتماع.", "This meeting cannot be edited.")}</Empty>;
        return (
          <>
            <PageTitle
              title={editing ? t("تعديل الاجتماع", "Edit meeting") : t("اجتماع جديد", "New meeting")}
              note={prev ? t(`استكمال لاجتماع ${tv(prev.title)} (${prev.ref})`, `Continues ${tv(prev.title)} (${prev.ref})`) : editing ? t("عند تغيير الموعد أو المكان سيُطلب منك إشعار المدعوين.", "If the time or place changes, you will be asked to notify invitees.") : undefined}
            />
            <MeetingForm key={editId ?? fromId ?? "new"} data={data} initial={editing ?? (prev ? followUpMeeting(prev, data) : blankMeeting())} />
          </>
        );
      }}
    </WithData>
  );
}
