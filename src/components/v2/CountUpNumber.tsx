"use client";

import React, { useEffect, useState } from "react";

const seenVisitKeys = new Set<string>();

export function CountUpNumber({
  visitKey,
  value,
  format,
  durationMs = 600,
  enabled = true,
  className = "",
}: {
  visitKey: string;
  value: number;
  format: (n: number) => string;
  durationMs?: number;
  enabled?: boolean;
  className?: string;
}) {
  const [animatedValue, setAnimatedValue] = useState<number | null>(null);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (reducedMotion || seenVisitKeys.has(visitKey) || value <= 0) {
      seenVisitKeys.add(visitKey);
      return;
    }

    seenVisitKeys.add(visitKey);
    let rafId = 0;
    const start = performance.now();

    const step = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      if (t < 1) {
        setAnimatedValue(Math.round(value * eased));
        rafId = window.requestAnimationFrame(step);
      } else {
        setAnimatedValue(null);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [visitKey, value, durationMs, enabled]);

  const finalText = format(value);
  const shownText = format(animatedValue ?? value);

  if (!enabled) {
    return <span className={`tabular-nums ${className}`}>{finalText}</span>;
  }

  return (
    <span className={`relative inline-grid tabular-nums ${className}`}>
      <span className="sr-only">{finalText}</span>
      <span aria-hidden="true" className="invisible col-start-1 row-start-1">
        {finalText}
      </span>
      <span aria-hidden="true" className="col-start-1 row-start-1">
        {shownText}
      </span>
    </span>
  );
}
