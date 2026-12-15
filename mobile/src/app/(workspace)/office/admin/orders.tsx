import { OfficePage } from "@/features/office/layout";
import { OrdersAdmin } from "@/features/office/cases";

export default function Screen() {
  return <OfficePage section="orders"><OrdersAdmin /></OfficePage>;
}
