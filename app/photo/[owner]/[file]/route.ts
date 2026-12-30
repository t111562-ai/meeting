import { database } from "@/lib/supabase";

const uuid = "[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const valid = new RegExp(`^${uuid}/${uuid}\\.jpg$`);

/** Sends a photo to the people the database lets see it. There is no public link, and browsers keep no copy. */
export async function GET(_: Request, { params }: RouteContext<"/photo/[owner]/[file]">) {
  const { owner, file } = await params;
  const path = `${owner}/${file}`;
  const db = valid.test(path) ? await database() : null;
  const { data } = (await db?.storage.from("avatars").download(path)) ?? {};
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  return data ? new Response(data, { headers: { ...headers, "Content-Type": "image/jpeg" } }) : new Response(null, { status: 404, headers });
}
