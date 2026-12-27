import { FormScreen } from "@/components/screens/FormScreen";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <FormScreen editId={(await params).id} />;
}
