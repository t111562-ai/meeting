"use client";

import { useEffect, useState } from "react";

export interface PrayerTimes { dhuhr: string; asr: string }

/** Kuwait City, using Kuwait's official calculation method (9). */
const url = (iso: string) =>
  `https://api.aladhan.com/v1/timingsByCity/${iso.split("-").reverse().join("-")}?city=Kuwait&country=Kuwait&method=9`;

const saved = new Map<string, PrayerTimes>();

async function load(iso: string, signal: AbortSignal): Promise<PrayerTimes> {
  const res = await fetch(url(iso), { signal });
  if (!res.ok) throw new Error(`Prayer times: ${res.status}`);
  const timings = (await res.json())?.data?.timings;
  const clock = (v: unknown) => /^\d{2}:\d{2}/.exec(String(v))?.[0];
  const dhuhr = clock(timings?.Dhuhr);
  const asr = clock(timings?.Asr);
  if (!dhuhr || !asr) throw new Error("Prayer times: unexpected reply");
  return { dhuhr, asr };
}

/** Times for one day: undefined while loading, null when they cannot be fetched. */
export function usePrayerTimes(iso: string): PrayerTimes | null | undefined {
  const [result, setResult] = useState<{ iso: string; times: PrayerTimes | null }>();
  useEffect(() => {
    if (!iso || saved.has(iso)) return;
    const stop = new AbortController();
    // Typing a date changes it several times, so wait for it to settle.
    const timer = setTimeout(() => {
      load(iso, stop.signal).then(
        (times) => { saved.set(iso, times); setResult({ iso, times }); },
        () => { if (!stop.signal.aborted) setResult({ iso, times: null }); },
      );
    }, 250);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [iso]);
  return saved.get(iso) ?? (result?.iso === iso ? result.times : undefined);
}

/** True when the prayer time falls inside the meeting. */
export function during(prayer: string, start: string, minutes: number) {
  const m = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5));
  return !!start && m(prayer) >= m(start) && m(prayer) < m(start) + minutes;
}
