import { redirect } from "next/navigation";

// old "Zone & Workstation" -> MASTER DATA › MODEL LINE (bookmarks and links keep their query)
export const instant = false;

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(await searchParams)) for (const x of [v ?? []].flat()) q.append(k, x);
  redirect(`/master/model-line${q.size ? `?${q}` : ""}`);
}
