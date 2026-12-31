"use client";

import Link from "next/link";
import { useLang } from "@/lib/i18n";
import type { Account } from "@/lib/types";
import { NewsBell } from "../news/NewsBell";
import { Avatar } from "../ui/Avatar";

export type Me = Pick<Account, "name" | "photo">;

/** Notifications and who is signed in, at the top of every screen. Opens the profile page. */
export function MyName({ me }: { me: Me }) {
  const { t } = useLang();
  return (
    <div className="no-print mb-4 flex items-center justify-end gap-3">
      <NewsBell />
      <Link href="/profile" title={t("حسابي", "Profile")} className="flex min-h-11 min-w-0 max-w-full items-center gap-2.5 rounded-full bg-surface py-1 pe-4 ps-1 shadow-card transition-colors hover:bg-stone-soft sm:max-w-sm">
        <Avatar name={me.name} photo={me.photo} className="size-9" />
        <span className="truncate text-sm font-semibold"><bdi>{me.name}</bdi></span>
      </Link>
    </div>
  );
}
