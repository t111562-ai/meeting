import { redirect } from "next/navigation";
import { ProfileScreen } from "@/components/screens/ProfileScreen";
import { listAccounts, myAccount } from "@/lib/account";

export default async function Page() {
  const me = await myAccount();
  if (!me) redirect("/login");
  const { accounts, people } = me.isAdmin ? await listAccounts() : { accounts: [], people: [] };
  return <ProfileScreen me={me} accounts={accounts} people={people} />;
}
