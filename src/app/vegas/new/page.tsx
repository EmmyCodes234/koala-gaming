import { redirect } from "next/navigation";

/** Bout creation moved into Play: challenge a friend with Vegas scoring on. */
export default function NewVegasBoutRedirectPage() {
  redirect("/play");
}
