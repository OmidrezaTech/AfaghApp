import type { SiteContent } from "@/lib/publicApi";
import Icon from "@/components/Icon";

export default function ContactDetails({ site }: {
  site: Pick<SiteContent, "phone" | "email" | "address">;
}) {
  const phone = site.phone.trim();
  const email = site.email.trim();
  const address = site.address.trim();
  const fields = [
    { label: "تلفن پشتیبانی", icon: "headset", value: phone, href: `tel:${phone.replace(/[\s()-]/g, "")}` },
    { label: "ایمیل", icon: "mail", value: email, href: `mailto:${email}` },
    { label: "نشانی", icon: "home", value: address },
  ].filter((field) => field.value);

  if (!fields.length) return null;

  return (
    <dl className="space-y-3 text-sm">
      {fields.map(({ label, icon, value, href }) => (
        <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-line pb-3 last:border-0 last:pb-0">
          <dt className="inline-flex items-center gap-2 text-muted">
            <Icon name={icon} size={16} className="shrink-0 text-accent" />
            {label}
          </dt>
          <dd className="min-w-0 break-words font-semibold">
            {href ? <a href={href} dir="ltr" className="hover:underline">{value}</a> : value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
