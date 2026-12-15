"use client";

import Link from "next/link";
import { useState } from "react";
import Icon from "@/components/Icon";
import type { Step } from "@/lib/landingContent";
import { numberFa } from "@/lib/landingCatalog";

const icons = ["edit", "chat", "card", "check"];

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
  const active = steps[Math.min(selected, steps.length - 1)];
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
                  aria-pressed={selected === index}
                  onClick={() => setSelected(index)}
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
          <div className="af-order-demo" aria-live="polite">
            <div className="af-order-top">
              <span>
                <i />
                <i />
                <i />
              </span>
              <span>پنل سفارش آفاق</span>
            </div>
            <div className="af-order-panel" key={selected}>
              <div className="af-order-tag">
                مرحله {numberFa(selected + 1)} از {numberFa(steps.length)}
              </div>
              <span className="af-order-icon">
                <Icon name={icons[selected % icons.length]} size={36} />
              </span>
              <strong>{active.title}</strong>
              <p>{active.text}</p>
              <div className="af-progress" aria-hidden="true">
                {steps.map((_, index) => (
                  <i key={index} data-done={index <= selected} />
                ))}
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
