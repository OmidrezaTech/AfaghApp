import { Guard } from "@/auth/guard";
import { SupportScreen } from "@/features/workspace/screens";

export default function StaffSupport() {
  return <Guard roles={["admin", "support"]} permission="chats"><SupportScreen office /></Guard>;
}
