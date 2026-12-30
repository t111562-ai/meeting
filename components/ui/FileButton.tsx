"use client";

import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import { useLang } from "@/lib/i18n";
import { Button } from "./Button";

/** Builds a file on this device and downloads it. */
export function FileButton({ icon: Icon, text, make }: { icon: LucideIcon; text: string; make: () => Promise<void> }) {
  const { t } = useLang();
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const run = async () => {
    setState("busy");
    try {
      await make();
      setState("idle");
    } catch (error) {
      console.error(error);
      setState("failed");
    }
  };
  return (
    <>
      <Button variant="outline" className="no-print" disabled={state === "busy"} onClick={() => void run()}><Icon size={18} />{state === "busy" ? t("جارٍ التجهيز…", "Preparing…") : text}</Button>
      {state === "failed" && <p role="alert" className="no-print self-center text-sm text-madder">{t("تعذّر تجهيز الملف. حاول مرة ثانية.", "The file could not be made. Try again.")}</p>}
    </>
  );
}
