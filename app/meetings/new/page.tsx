import { FormScreen } from "@/components/screens/FormScreen";

export default async function Page({ searchParams }: { searchParams: Promise<{ from?: string; copy?: string }> }) {
  const { from, copy } = await searchParams;
  return <FormScreen fromId={from} copyId={copy} />;
}
