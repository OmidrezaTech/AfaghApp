"use client";

/** اسکریپت ضد فلاش: قبل از hydrate شدن React، تم ذخیره‌شده را روی <html> اعمال می‌کند */
export default function ThemeScript() {
  const code = `(function(){try{var m=localStorage.getItem("afagh-theme");document.documentElement.classList.toggle("dark",m==="dark");document.documentElement.style.colorScheme=m==="dark"?"dark":"light";}catch(e){}})();`;
  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}
