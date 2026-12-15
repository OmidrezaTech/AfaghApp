import { Guard } from "@/auth/guard";
import { SupportDetailScreen } from "@/features/workspace/screens";

export default function StaffTicket() {
  return <Guard roles={["admin", "support"]} permission="chats"><SupportDetailScreen /></Guard>;
}
