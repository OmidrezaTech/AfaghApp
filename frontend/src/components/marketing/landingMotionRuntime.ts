export function enableScrollReveals(main: HTMLElement) {
  if (!("IntersectionObserver" in window)) return;
  const outside = new WeakSet<Element>();
  const running = new Map<Element, Animation[]>();
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const target = entry.target;
      if (!entry.isIntersecting) {
        outside.add(target);
        running.get(target)?.forEach((animation) => animation.cancel());
        continue;
      }
      if (!outside.delete(target) || target.contains(document.activeElement)) continue;
      const midpoint = (entry.rootBounds?.top ?? 0) + (entry.rootBounds?.height ?? innerHeight) / 2;
      const offset = entry.boundingClientRect.top >= midpoint ? 20 : -20;
      // Observe the section and move its contents so its intersection bounds stay stable.
      const animations = Array.from(target.children, (element) => element.animate(
        [{ opacity: 0.86, translate: `0 ${offset}px` }, { opacity: 1, translate: "0 0" }],
        { duration: 540, easing: "cubic-bezier(.22, 1, .36, 1)" },
      ));
      running.set(target, animations);
      void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
        if (running.get(target) === animations) running.delete(target);
      });
    }
  });
  main.querySelectorAll("[data-scroll-reveal]").forEach((section) => observer.observe(section));
  return () => {
    observer.disconnect();
    running.forEach((animations) => animations.forEach((animation) => animation.cancel()));
  };
}
