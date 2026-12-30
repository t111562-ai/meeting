"use client";

import { Vote as VoteIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useLang } from "@/lib/i18n";
import { ballotLabels } from "@/lib/labels";
import { ballotItems, isBlank, isVoter, attended, quorum, tally, voters } from "@/lib/meeting";
import { castVote, useData } from "@/lib/store";
import type { Ballot, Meeting, Proposal, Recommendation } from "@/lib/types";
import { Button } from "../ui/Button";
import { Confirm } from "../ui/Dialog";
import { Choice } from "../ui/Fields";

type Item = Recommendation | Proposal;
const order: Ballot[] = ["for", "against", "abstain"];
const bars: Record<Ballot, string> = { for: "bg-palm", against: "bg-madder", abstain: "bg-saffron" };

/** The count of a vote, and who voted what. */
export function VoteResult({ meeting: m, item }: { meeting: Meeting; item: Item }) {
  const { t, tv } = useLang();
  if (!item.voting) return null;
  const r = tally(m, item);
  const cast = order.reduce((n, k) => n + r[k].length, 0);
  if (!cast) return <p className="text-sm text-muted">{t("لم يُسجل أي صوت بعد.", "No votes recorded yet.")}</p>;
  const verdict = r.for.length > r.against.length ? t("الأغلبية موافقة", "Majority for") : r.for.length < r.against.length ? t("الأغلبية معترضة", "Majority against") : t("تعادل الأصوات", "Tied vote");
  return (
    <div className="grid gap-2 text-sm">
      <p className="font-semibold">{t("نتيجة التصويت", "Vote")}: {verdict}</p>
      <div aria-hidden className="flex h-2 max-w-md gap-1">{order.filter((k) => r[k].length).map((k) => <span key={k} style={{ flexGrow: r[k].length }} className={`rounded-full ${bars[k]}`} />)}</div>
      <ul className="grid gap-0.5">
        {order.filter((k) => r[k].length).map((k) => <li key={k}><b>{t(ballotLabels[k].ar, ballotLabels[k].en)} {r[k].length}</b><span className="text-muted">: {r[k].map((p) => tv(p.name)).join(t("، ", ", "))}</span></li>)}
      </ul>
    </div>
  );
}

/** Opens a vote on a recommendation or proposal, and records the votes of those present. */
export function VoteEditor({ meeting: m, item, onVoting }: { meeting: Meeting; item: Item; onVoting: (voting: boolean) => void }) {
  const { t, tv } = useLang();
  const meId = useData()?.me.personId;
  const [asking, setAsking] = useState(false);
  const count = item.votes?.length ?? 0;
  if (!item.voting) return <Button variant="quiet" className="justify-self-start px-0" disabled={isBlank(item.text)} onClick={() => onVoting(true)}><VoteIcon size={18} />{t("طرح للتصويت", "Put to a vote")}</Button>;
  return (
    <div className="grid gap-3 rounded-xl bg-ground p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><b>{t("التصويت", "Vote")}</b><p className="text-sm text-muted">{t("الأصوات بالأسماء، وتظهر في المحضر. يُقفل النص بعد أول صوت.", "Votes are by name and shown in the minutes. The text locks after the first vote.")}</p></div>
        <Button variant="outline" onClick={() => (count ? setAsking(true) : onVoting(false))}>{t("إلغاء التصويت", "Cancel vote")}</Button>
      </div>
      {!quorum(m).met ? (
        <p className="rounded-xl bg-saffron-soft p-3 text-sm text-saffron-ink">{t("لا يبدأ التصويت قبل اكتمال النصاب.", "Voting starts once there is a quorum.")} <Link className="font-semibold underline" href={`/meetings/${m.id}?tab=attendance`}>{t("سجّل الحضور", "Record attendance")}</Link></p>
      ) : (
        <ul className="grid gap-3">
          {voters(m).map((p) => {
            const vote = item.votes?.find((v) => v.personId === p.id);
            const own = vote?.via === "account" && p.id !== meId;
            return (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 max-sm:[&_button]:px-2">
                <span className="min-w-0 break-words font-semibold">{tv(p.name)}</span>
                {own ? <span className="text-sm"><b>{t(ballotLabels[vote.choice].ar, ballotLabels[vote.choice].en)}</b> <span className="text-muted">({t("صوّت من حسابه", "voted from their account")})</span></span>
                  : <Choice name={t(`صوت ${tv(p.name)}`, `Vote of ${tv(p.name)}`)} value={vote?.choice ?? null} labels={ballotLabels} onChange={(v) => castVote(m.id, item.id, p.id, v)} />}
              </li>
            );
          })}
        </ul>
      )}
      <VoteResult meeting={m} item={item} />
      {asking && (
        <Confirm
          title={t("إلغاء هذا التصويت؟", "Cancel this vote?")} action={t("إلغاء التصويت", "Cancel vote")} onClose={() => setAsking(false)}
          body={t(`تُحذف الأصوات المسجلة، وعددها ${count}.`, `The recorded votes (${count}) are deleted.`)}
          onConfirm={() => { setAsking(false); onVoting(false); }}
        />
      )}
    </div>
  );
}

/** Open votes waiting for the signed-in member. */
export function MyVotes({ meeting: m }: { meeting: Meeting }) {
  const { t, tv } = useLang();
  const meId = useData()?.me.personId;
  const me = m.participants.find((p) => p.id === meId);
  const items = ballotItems(m);
  if (!me || !isVoter(me) || !items.length) return null;
  const why = !attended(me) ? t("وقّع حضورك أولاً لتصوّت.", "Sign your attendance first, then vote.") : !quorum(m).met ? t("يُفتح التصويت عند اكتمال النصاب.", "Voting opens once there is a quorum.") : "";
  return (
    <div className="mt-5 border-t border-line pt-4">
      <p className="mb-1 font-semibold">{t("قرارات مطروحة للتصويت", "Decisions put to a vote")}</p>
      <p className="mb-3 text-sm text-muted">{why || t("صوتك يظهر باسمك في المحضر، ويمكنك تغييره حتى الأرشفة.", "Your vote is shown by name in the minutes. You can change it until they are archived.")}</p>
      <ul className="grid gap-4">
        {items.map((d) => (
          <li key={d.id} className="grid gap-2">
            <p className="whitespace-pre-line break-words">{tv(d.text)}</p>
            {!why && <Choice name={t("صوتك", "Your vote")} value={d.votes?.find((v) => v.personId === me.id)?.choice ?? null} labels={ballotLabels} onChange={(v) => castVote(m.id, d.id, me.id, v)} />}
          </li>
        ))}
      </ul>
    </div>
  );
}
