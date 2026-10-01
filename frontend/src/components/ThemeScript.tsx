"use client";

/** اسکریپت ضد فلاش: قبل از hydrate شدن React، تم ذخیره‌شده را روی <html> اعمال می‌کند */
export default function ThemeScript() {
  const code = `(function(){try{var m=localStorage.getItem("afagh-theme");if(m==="light"){document.documentElement.classList.remove("dark");document.documentElement.style.colorScheme="light";}}catch(e){}})();`;
  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}
