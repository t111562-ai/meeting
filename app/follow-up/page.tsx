import { FollowUpScreen } from "@/components/screens/FollowUpScreen";

export default async function Page({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  return <FollowUpScreen view={(await searchParams).view} />;
}
