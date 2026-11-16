import type { ReactNode } from "react";
import Icon from "@/components/Icon";

export default function PageHeading({
  icon,
  children,
  className = "",
}: {
  icon: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <header className={`dashboard-title ${className}`}>
      <span aria-hidden="true">
        <Icon name={icon} size={64} />
      </span>
      <h1>{children}</h1>
    </header>
  );
}
