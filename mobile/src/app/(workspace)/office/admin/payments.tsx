import { OfficePage } from "@/features/office/layout";
import PaymentsAdmin from "@/features/office/finance";

export default function Screen() {
  return <OfficePage section="payments"><PaymentsAdmin /></OfficePage>;
}
