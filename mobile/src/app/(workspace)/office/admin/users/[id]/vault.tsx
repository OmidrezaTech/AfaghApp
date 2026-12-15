import { OfficePage } from "@/features/office/layout";
import { UserAdminVault } from "@/features/office/people";

export default function Screen() {
  return <OfficePage section="users"><UserAdminVault /></OfficePage>;
}
