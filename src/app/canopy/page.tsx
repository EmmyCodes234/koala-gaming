import { permanentRedirect } from "next/navigation";

export default async function CanopyRedirectPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const qs = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (typeof val === "string") qs.set(key, val);
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  permanentRedirect(`/tournaments/canopy${suffix}`);
}
