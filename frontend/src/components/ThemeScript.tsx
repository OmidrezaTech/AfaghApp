"use client";

/** اسکریپت ضد فلاش: قبل از hydrate شدن React، تم ذخیره‌شده را روی <html> اعمال می‌کند */
export default function ThemeScript() {
  const code = `(function(){try{var m=localStorage.getItem("afagh-theme")||"system";var d=m==="dark"||(m==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;r.classList.toggle("dark",d);r.style.colorScheme=d?"dark":"light";r.dataset.theme=m;}catch(e){}})();`;
  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}
