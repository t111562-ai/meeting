"use client";

import { ErrorScreen } from "@/components/screens/ErrorScreen";

export default function Page({ error, reset }: { error: Error; reset: () => void }) {
  return <ErrorScreen error={error} retry={reset} />;
}
