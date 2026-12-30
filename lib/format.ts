import type { Lang } from "./types";

const locale = (lang: Lang) => (lang === "ar" ? "ar-KW-u-ca-gregory-nu-latn" : "en-GB");

export const uid = () => crypto.randomUUID();

export function toISO(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export const today = () => toISO(new Date());
export function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T12:00`);
  d.setDate(d.getDate() + days);
  return toISO(d);
}
export const nowTime = () => new Date().toTimeString().slice(0, 5);

export function daysUntil(iso: string) {
  const a = new Date(`${today()}T12:00`).getTime();
  return Math.round((new Date(`${iso}T12:00`).getTime() - a) / 86400000);
}

export function fmtDate(iso: string, lang: Lang, style: "long" | "short" = "long") {
  if (!iso) return "—";
  return new Date(`${iso}T12:00`).toLocaleDateString(
    locale(lang),
    style === "long"
      ? { weekday: "long", day: "numeric", month: "long", year: "numeric" }
      : { day: "numeric", month: "short", year: "numeric" },
  );
}
export const fmtDay = (iso: string) => String(Number(iso.slice(8, 10)));
export const fmtMonth = (iso: string, lang: Lang) =>
  new Date(`${iso}T12:00`).toLocaleDateString(locale(lang), { month: "short" });

export const fmtMonthYear = (iso: string, lang: Lang) =>
  new Date(`${iso}T12:00`).toLocaleDateString(locale(lang), { month: "long", year: "numeric" });
export const fmtWeekday = (iso: string, lang: Lang, style: "long" | "narrow") =>
  new Date(`${iso}T12:00`).toLocaleDateString(locale(lang), { weekday: style });
/** The whole weeks, Sunday first, that cover a month. */
export function monthDays(month: string): string[] {
  const [y, m] = month.split("-").map(Number);
  const lead = new Date(y, m - 1, 1).getDay();
  const cells = Math.ceil((lead + new Date(y, m, 0).getDate()) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => toISO(new Date(y, m - 1, 1 - lead + i)));
}

export function fmtTime(time: string, lang: Lang) {
  if (!time) return "—";
  return new Date(`2000-01-01T${time}`).toLocaleTimeString(locale(lang), { hour: "numeric", minute: "2-digit", hour12: true });
}
export function fmtStamp(iso: string, lang: Lang) {
  return new Date(iso).toLocaleString(locale(lang), { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
}
export function endTime(time: string, minutes: number) {
  const [h, m] = time.split(":").map(Number);
  const total = (h * 60 + m + minutes) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}
export function fmtDuration(min: number, lang: Lang) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (lang === "en") return [h && `${h} h`, (m || !h) && `${m} min`].filter(Boolean).join(" ");
  const hours = h === 1 ? "ساعة" : h === 2 ? "ساعتان" : h ? `${h} ${h <= 10 ? "ساعات" : "ساعة"}` : "";
  const mins = m || !h ? `${m} ${m >= 3 && m <= 10 ? "دقائق" : "دقيقة"}` : "";
  return [hours, mins].filter(Boolean).join(" و");
}
export function fmtRelative(iso: string, lang: Lang) {
  const n = daysUntil(iso);
  return new Intl.RelativeTimeFormat(locale(lang), { numeric: "auto" }).format(n, "day");
}
