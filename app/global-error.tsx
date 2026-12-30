"use client";

import "./globals.css";

/** The last resort, when the frame of the site itself fails. The chosen language is not known here, so it uses both. */
export default function Page() {
  return (
    <html lang="ar" dir="rtl">
      <body className="grid min-h-dvh place-items-center p-6 text-center">
        <main className="grid max-w-md justify-items-center gap-4">
          <title>محضر | Mahdar</title>
          <h1 className="text-2xl font-bold">تعذّر فتح الموقع</h1>
          <p className="text-muted">ما حُفظ لم يتأثر. حدّث الصفحة.</p>
          <p lang="en" dir="ltr" className="text-muted">The site could not open. What is saved is not affected. Reload the page.</p>
          <button type="button" onClick={() => window.location.reload()} className="min-h-11 rounded-xl bg-brand px-4 font-semibold text-white">تحديث · Reload</button>
        </main>
      </body>
    </html>
  );
}
