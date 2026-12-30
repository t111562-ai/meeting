"use client";

import { FileText } from "lucide-react";
import { useLang } from "@/lib/i18n";
import { download } from "@/lib/message";
import type { Meeting } from "@/lib/types";
import { FileButton } from "../ui/FileButton";

export function WordButton({ meeting: m }: { meeting: Meeting }) {
  const { t, lang } = useLang();
  return (
    <FileButton
      icon={FileText} text={t("ملف Word", "Word file")}
      make={async () => {
        const { minutesFile } = await import("@/lib/word");
        download(`${m.ref}.docx`, await minutesFile(m, lang), "");
      }}
    />
  );
}
