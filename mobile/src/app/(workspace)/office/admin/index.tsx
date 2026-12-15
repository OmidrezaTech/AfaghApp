import { Guard } from "@/auth/guard";
import { AdminDashboard } from "@/features/operations/screens";

export default function OfficeAdmin() {
  return <Guard roles={["admin", "support"]} permission="dashboard"><AdminDashboard /></Guard>;
}
