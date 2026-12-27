import { MeetingScreen } from "@/components/screens/MeetingScreen";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  return <MeetingScreen id={(await params).id} tab={(await searchParams).tab ?? "prepare"} />;
}
