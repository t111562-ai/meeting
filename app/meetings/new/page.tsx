import { FormScreen } from "@/components/screens/FormScreen";

export default async function Page({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  return <FormScreen fromId={(await searchParams).from} />;
}
