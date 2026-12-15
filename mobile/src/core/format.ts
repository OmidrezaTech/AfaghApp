const digits = "۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩";
const localized = new Intl.NumberFormat("fa-IR");
const persianDate = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  dateStyle: "medium",
  timeZone: "Asia/Tehran",
});

export function asciiDigits(value: string): string {
  return value.replace(/[۰-۹٠-٩]/g, (digit) => String(digits.indexOf(digit) % 10));
}

export function iranianPhone(value: string): string {
  const normalized = asciiDigits(value).replace(/[\s-]/g, "");
  return normalized.replace(/^(?:\+98|98)(?=9\d{9}$)/, "0");
}

export function searchText(value: string): string {
  return asciiDigits(value).normalize("NFKC").replace(/ي|ى/g, "ی").replace(/ك/g, "ک")
    .replace(/[\u064b-\u065f]/g, "").replace(/[\s\u200c]+/g, " ").trim().toLowerCase();
}

export function number(value: number): string {
  return localized.format(value);
}

export function money(value: number): string {
  return `${number(value)} تومان`;
}

export function date(value: string | number | null | undefined): string {
  if (value == null) return "—";
  const zoned = typeof value === "string" && /^\d{4}-\d{2}-\d{2}T[\d:.]+$/.test(value) ? `${value}Z` : value;
  const timestamp = new Date(zoned);
  return Number.isNaN(timestamp.getTime()) ? "—" : persianDate.format(timestamp);
}

export function positiveId(value: string | undefined): number {
  if (!value || !/^[1-9]\d*$/.test(value)) return 0;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : 0;
}
