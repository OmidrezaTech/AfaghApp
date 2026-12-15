import { OfficePage } from "@/features/office/layout";
import { BlogEdit } from "@/features/office/content";

export default function Screen() {
  return <OfficePage section="blog"><BlogEdit create /></OfficePage>;
}
