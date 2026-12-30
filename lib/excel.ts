import type { Lang } from "./types";

export type Cell = string | number | Date | null;
export interface Sheet { name: string; head: string[]; widths: number[]; rows: Cell[][] }
/** A calendar day as Excel expects it, without shifting it by the time zone. */
export const excelDay = (iso: string) => (iso ? new Date(`${iso}T00:00:00Z`) : null);

/** Downloads a workbook. The library is loaded only when someone asks for a file. */
export async function saveExcel(fileName: string, sheets: Sheet[], lang: Lang) {
  const { default: write } = await import("write-excel-file/browser");
  await write(sheets.map((s) => ({
    sheet: s.name, columns: s.widths.map((width) => ({ width })), stickyRowsCount: 1, rightToLeft: lang === "ar", dateFormat: "yyyy-mm-dd",
    data: [s.head.map((value) => ({ value, fontWeight: "bold" as const, backgroundColor: "#33383d", textColor: "#ffffff" })), ...s.rows],
  }))).toFile(fileName);
}
