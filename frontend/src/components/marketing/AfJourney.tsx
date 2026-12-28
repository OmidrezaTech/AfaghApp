"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Icon from "@/components/Icon";
import type { Step } from "@/lib/landingContent";
import { numberFa } from "@/lib/landingCatalog";

const icons = ["edit", "chat", "card", "check"];
const stepDelay = 5000;

export default function AfJourney({
  title,
  text,
  steps,
}: {
  title: string;
  text?: string;
  steps: Step[];
}) {
  const [selected, setSelected] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const stepCount = steps.length;
  const activeIndex = selected < stepCount ? selected : 0;
  const active = steps[activeIndex];

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncPlayback = () => setIsPlaying(!preference.matches);
    syncPlayback();
    preference.addEventListener("change", syncPlayback);
    return () => preference.removeEventListener("change", syncPlayback);
  }, []);

  useEffect(() => {
    if (!isPlaying || stepCount < 2) return;
    const timer = window.setTimeout(() => {
      setSelected((activeIndex + 1) % stepCount);
    }, stepDelay);
    return () => window.clearTimeout(timer);
  }, [activeIndex, isPlaying, stepCount]);

  if (!active) return null;
  return (
    <section id="order-process" className="af-journey af-section">
      <div className="af-wrap">
        <span className="af-kicker">راهنمای ثبت درخواست</span>
        <h2>{title}</h2>
        {text && <p className="af-lead">{text}</p>}
        <div className="af-journey-layout">
          <ol className="af-steps">
            {steps.map((step, index) => (
              <li key={index}>
                <button
                  type="button"
                  aria-pressed={activeIndex === index}
                  onClick={() => { setSelected(index); setIsPlaying(false); }}
                >
                  <span className="af-step-number">{numberFa(index + 1)}</span>
                  <span>
                    <strong>{step.title}</strong>
                    <span>{step.text}</span>
                  </span>
                  <Icon name="arrow" size={19} />
                </button>
              </li>
            ))}
          </ol>
          <div className="af-order-demo">
            <div className="af-order-top">
              <span>نمونه مراحل سفارش</span>
              {stepCount > 1 && (
                <button type="button" className="af-journey-control" onClick={() => setIsPlaying((playing) => !playing)}>
                  {isPlaying ? "توقف نمایش خودکار" : "نمایش خودکار"}
                </button>
              )}
            </div>
            <div aria-live={isPlaying ? "off" : "polite"}>
              <div className="af-order-panel" key={activeIndex}>
                <div className="af-order-tag">
                  مرحله {numberFa(activeIndex + 1)} از {numberFa(stepCount)}
                </div>
                <span className="af-order-icon">
                  <Icon name={icons[activeIndex % icons.length]} size={36} />
                </span>
                <strong>{active.title}</strong>
                <p>{active.text}</p>
                <div className="af-progress" aria-hidden="true">
                  {steps.map((_, index) => (
                    <i key={index} data-done={index <= activeIndex} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
        <Link className="af-btn af-btn-primary" href="/services">
          انتخاب خدمت <Icon name="arrow" size={17} />
        </Link>
      </div>
    </section>
  );
}
