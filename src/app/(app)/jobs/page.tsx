import { redirect } from "next/navigation";

// Jobs now live on the Labor page's Jobs tab (ongoing and completed, with
// job number, client, address, company and foreman). Old links land there.
export default function JobsPage() {
  redirect("/labor");
}
