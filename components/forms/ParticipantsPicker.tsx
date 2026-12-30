"use client";

import { UserPlus } from "lucide-react";
import { useState } from "react";
import { useLang } from "@/lib/i18n";
import { roleLabels } from "@/lib/labels";
import { toParticipant } from "@/lib/meeting";
import { addPerson } from "@/lib/store";
import type { Participant, Person, Role } from "@/lib/types";
import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/Button";
import { Select, useOptions } from "../ui/Fields";
import { Panel } from "../ui/Panel";
import { cx } from "../ui/cx";
import { NewPersonForm } from "./NewPersonForm";

export function ParticipantsPicker({ people, value, original, onChange, error }: {
  people: Person[]; value: Participant[]; original: Participant[]; onChange: (v: Participant[]) => void; error?: string | false;
}) {
  const { t, tv } = useLang();
  const options = useOptions();
  const [adding, setAdding] = useState(false);
  const everyone: Person[] = [...people, ...value.filter((v) => !people.some((p) => p.id === v.id))];

  const toggle = (p: Person) =>
    onChange(value.some((v) => v.id === p.id) ? value.filter((v) => v.id !== p.id) : [...value, original.find((o) => o.id === p.id) ?? toParticipant(p)]);
  /** A meeting has one chair and one secretary, so the previous holder becomes a member. */
  const setRole = (id: string, role: Role) =>
    onChange(value.map((v) => (v.id === id ? { ...v, role } : (role === "chair" || role === "secretary") && v.role === role ? { ...v, role: "member" } : v)));

  return (
    <Panel
      title={t("المشاركون", "Participants")}
      note={t(`المختارون: ${value.length}`, `Selected: ${value.length}`)}
      action={!adding && <Button variant="outline" onClick={() => setAdding(true)}><UserPlus size={18} />{t("شخص جديد", "New person")}</Button>}
    >
      {error && <p role="alert" className="mb-3 text-sm text-madder">{error}</p>}
      <ul className="grid gap-2 md:grid-cols-2">
        {everyone.map((p) => {
          const chosen = value.find((v) => v.id === p.id);
          return (
            <li key={p.id} className={cx("flex flex-wrap items-center gap-2 rounded-xl border p-2", chosen ? "border-gold bg-gold-soft/60" : "border-line")}>
              <label className="flex min-h-11 min-w-0 flex-1 basis-44 items-center gap-3 px-1">
                <input type="checkbox" className="size-5 shrink-0 accent-brand" checked={!!chosen} onChange={() => toggle(p)} />
                <Avatar name={tv(p.name)} className="hidden sm:grid" />
                <span className="min-w-0"><b className="block">{tv(p.name)}</b><span className="block text-sm text-muted">{tv(p.title)}</span></span>
              </label>
              {chosen && (
                <Select className="basis-36 sm:w-40 sm:grow-0" aria-label={t(`دور ${tv(p.name)}`, `Role of ${tv(p.name)}`)} value={chosen.role} onChange={(r) => setRole(p.id, r as Role)} options={options(roleLabels)} />
              )}
            </li>
          );
        })}
      </ul>
      {adding && (
        <NewPersonForm
          onCancel={() => setAdding(false)}
          onAdd={(p) => {
            addPerson(p);
            onChange([...value, toParticipant(p)]);
            setAdding(false);
          }}
        />
      )}
    </Panel>
  );
}
