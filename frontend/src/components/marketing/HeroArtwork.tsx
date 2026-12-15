export const heroImage = {
  path: "/afagh-hero-office-1440.jpg",
  alt: "خانمی در حال انجام کارهای اداری با لپ‌تاپ در دفتر کار",
  width: 1440,
  height: 810,
};

const imageSizes = "(max-width: 760px) calc(100vw - 56px), (max-width: 1224px) 48vw, 580px";

export default function HeroArtwork({ siteName }: { siteName: string }) {
  return (
    <figure className="landing-hero-visual">
      <div className="landing-hero-label">
        <strong>{siteName}</strong>
        <span>پیشخوان آنلاین خدمات اداری</span>
      </div>
      <div className="landing-image">
        <picture>
          <source
            type="image/webp"
            srcSet="/afagh-hero-office-640.webp 640w, /afagh-hero-office-960.webp 960w, /afagh-hero-office-1440.webp 1440w"
            sizes={imageSizes}
          />
          <img
            src={heroImage.path}
            srcSet={`/afagh-hero-office-640.jpg 640w, /afagh-hero-office-960.jpg 960w, ${heroImage.path} 1440w`}
            sizes={imageSizes}
            width={heroImage.width}
            height={heroImage.height}
            alt={heroImage.alt}
            loading="eager"
            fetchPriority="high"
            decoding="async"
          />
        </picture>
      </div>
      <figcaption className="landing-hero-caption">
        <strong>هر درخواست، یک پروندهٔ کامل</strong>
        مدارک، گفت‌وگو با کارشناس و نتیجهٔ کار را در همان پرونده پیدا می‌کنید.
      </figcaption>
    </figure>
  );
}
