import { ResetScreen } from "@/components/screens/ResetScreen";

export default async function Page({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  return <ResetScreen code={typeof code === "string" ? code : ""} />;
}
