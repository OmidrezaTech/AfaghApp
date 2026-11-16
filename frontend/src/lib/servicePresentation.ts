/** Keep service discovery consistent across public and signed-in screens. */
export function normalizeSearch(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u200c\u200e\u200f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("fa-IR");
}

export function serviceIcon(name: string): string {
  if (/خودرو|خلافی|پلاک|گواهینامه/.test(name)) return "car";
  if (/مالیات|مالی|اظهارنامه/.test(name)) return "receipt";
  if (/شرکت|ثبتی|کسب/.test(name)) return "building";
  if (/هویت|شناسنامه|کارت ملی|ثبت احوال/.test(name)) return "user";
  if (/بیمه|تأمین|تامین/.test(name)) return "badge";
  if (/تحصیل|دانش|آموزش|مدرسه/.test(name)) return "graduation";
  if (/قضا|حقوق|دادگستری|ثنا/.test(name)) return "gavel";
  return "briefcase";
}
