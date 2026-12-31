"use client";

import React, { useEffect, useState, type ReactNode } from "react";

export type SkyPeriod = "dawn" | "day" | "dusk" | "night";

const CLOUDS = [
  {
    d: "M470 190a34 34 0 0 1 8-67a50 50 0 0 1 94-14a40 40 0 0 1 58 34a26 26 0 0 1-4 47Z",
    o: 1,
  },
  {
    d: "M640 215a32 32 0 0 1 6-62a48 48 0 0 1 90-12a38 38 0 0 1 56 32a24 24 0 0 1-4 42Z",
    o: 0.94,
  },
  {
    d: "M590 130a26 26 0 0 1 6-52a40 40 0 0 1 74-10a32 32 0 0 1 46 26a20 20 0 0 1-4 36Z",
    o: 0.86,
  },
  {
    d: "M760 165a30 30 0 0 1 6-58a46 46 0 0 1 84-12a36 36 0 0 1 54 30a22 22 0 0 1-4 40Z",
    o: 0.78,
  },
];

export function periodAt(hour: number): SkyPeriod {
  if (hour >= 5 && hour < 9) return "dawn";
  if (hour >= 9 && hour < 17) return "day";
  if (hour >= 17 && hour < 20) return "dusk";
  return "night";
}

export function greetingAt(hour: number): string {
  if (hour >= 5 && hour <= 11) return "Good morning";
  if (hour >= 12 && hour <= 16) return "Good afternoon";
  return "Good evening";
}

export function useDeviceSkyClock(): {
  period: SkyPeriod;
  greeting: string;
  mounted: boolean;
} {
  const [state, setState] = useState<{
    period: SkyPeriod;
    greeting: string;
    mounted: boolean;
  }>({
    period: "day",
    greeting: "Hello",
    mounted: false,
  });

  useEffect(() => {
    const update = () => {
      const hour = new Date().getHours();
      setState({
        period: periodAt(hour),
        greeting: greetingAt(hour),
        mounted: true,
      });
    };
    update();
    const timer = setInterval(update, 60_000);
    return () => clearInterval(timer);
  }, []);

  return state;
}

export function SkyScene({
  total,
  open,
  period: controlledPeriod,
  className = "",
  children,
}: {
  total: number; // alerts due today, open and done
  open: number; // alerts still open
  period?: SkyPeriod;
  className?: string;
  children: ReactNode;
}) {
  const clock = useDeviceSkyClock();
  const period = controlledPeriod ?? clock.period;

  const shown =
    total > 0
      ? Math.min(CLOUDS.length, Math.ceil((Math.max(0, open) / total) * CLOUDS.length))
      : 0;

  return (
    <section
      className={`v2-sky ${className}`}
      data-period={period}
      data-clouds-shown={shown}
    >
      <svg
        viewBox="0 0 1200 520"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        {period === "night" && (
          <g fill="#ffffff" opacity="0.55">
            <circle cx="140" cy="70" r="2.2" />
            <circle cx="290" cy="110" r="1.8" />
            <circle cx="430" cy="55" r="2.4" />
            <circle cx="880" cy="64" r="2" />
            <circle cx="1010" cy="105" r="2.2" />
            <circle cx="1120" cy="58" r="1.7" />
          </g>
        )}
        <g
          className="v2-sun"
          style={{ transform: `translateY(${shown * 22}px)` }}
          fill="var(--sun)"
        >
          <circle cx="920" cy="128" r="82" opacity="0.32" />
          <circle cx="920" cy="128" r="52" />
        </g>
        <path
          d="M0 330Q170 230 340 300T700 270T1200 300V520H0Z"
          fill="var(--hill-far)"
        />
        <path
          d="M0 370Q240 290 480 350T940 320T1200 350V520H0Z"
          fill="var(--hill-mid)"
        />
        <path
          d="M0 420Q300 350 640 400T1200 385V520H0Z"
          fill="var(--hill-near)"
        />
        {CLOUDS.map((cloud, i) => (
          <path
            key={cloud.d}
            className="v2-cloud"
            data-gone={i >= shown}
            d={cloud.d}
            fill="var(--cloud)"
            fillOpacity={cloud.o}
          />
        ))}
      </svg>
      <div className="v2-sky-content">{children}</div>
    </section>
  );
}
