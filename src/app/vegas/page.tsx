import { redirect } from "next/navigation";

/** The standalone Vegas hub was retired: Vegas scoring is now a creation-time
 *  toggle in Play (friend matches) and tournament setup. */
export default function VegasHubRedirectPage() {
  redirect("/play");
}
