import type { Metadata } from "next";
import { IBM_Plex_Sans_Arabic, Noto_Kufi_Arabic, Reem_Kufi } from "next/font/google";
import { cookies } from "next/headers";
import { AppShell } from "@/components/layout/AppShell";
import { myAccount } from "@/lib/account";
import { LangProvider } from "@/lib/i18n";
import "./globals.css";

const plex = IBM_Plex_Sans_Arabic({ variable: "--font-plex", subsets: ["arabic", "latin"], weight: ["400", "600", "700"] });
const kufi = Noto_Kufi_Arabic({ variable: "--font-kufi", subsets: ["arabic", "latin"] });
const reem = Reem_Kufi({ variable: "--font-reem", subsets: ["arabic", "latin"] });

export const metadata: Metadata = {
  title: "محضر | Mahdar",
  description: "إدارة الاجتماعات من الدعوة إلى الأرشيف. Meetings from invitation to archive.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const lang = (await cookies()).get("lang")?.value === "en" ? "en" : "ar";
  // The page itself reports a database that does not answer.
  const me = await myAccount().catch(() => null);
  return (
    <html lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} className={`${plex.variable} ${kufi.variable} ${reem.variable} antialiased`}>
      <body>
        <LangProvider initial={lang}>
          <AppShell me={me && { name: me.name, photo: me.photo }}>{children}</AppShell>
        </LangProvider>
      </body>
    </html>
  );
}
