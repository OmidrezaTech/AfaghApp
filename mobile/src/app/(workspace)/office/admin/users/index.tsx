import { OfficePage } from "@/features/office/layout";
import { UsersAdmin } from "@/features/office/people";

export default function Screen() {
  return <OfficePage section="users"><UsersAdmin /></OfficePage>;
}
