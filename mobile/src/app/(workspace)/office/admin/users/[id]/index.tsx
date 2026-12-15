import { OfficePage } from "@/features/office/layout";
import { UserAdminDetail } from "@/features/office/people";

export default function Screen() {
  return <OfficePage section="users"><UserAdminDetail /></OfficePage>;
}
