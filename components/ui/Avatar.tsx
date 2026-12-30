"use client";

import Image from "next/image";
import { useState } from "react";
import { cx } from "./cx";

/** A person's photo, or the first letter of their name. It always sits beside the name itself. */
export function Avatar({ name, photo, className }: { name: string; photo?: string; className?: string }) {
  const [broken, setBroken] = useState("");
  return (
    <span aria-hidden className={cx("grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-gold-soft font-display text-base font-semibold text-gold-ink", className)}>
      {photo && photo !== broken
        ? <Image key={photo} src={`/photo/${photo}`} alt="" width={256} height={256} unoptimized loading="eager" onError={() => setBroken(photo)} className="size-full object-cover" />
        : [...name.trim()][0]?.toUpperCase() ?? "؟"}
    </span>
  );
}
