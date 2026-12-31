import React from "react";

interface BrandLogoProps {
  size?: number;
  showTagline?: boolean;
  compact?: boolean;
  badgeText?: string;
}

export function BrandLogo({
  size = 36,
  showTagline = true,
  compact = false,
  badgeText,
}: BrandLogoProps) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 44 44"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 drop-shadow-xs"
        aria-label="AlertMinder Brand Icon"
      >
        <defs>
          <linearGradient id="amGrad" x1="0" y1="0" x2="44" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1D4ED8" />
            <stop offset="100%" stopColor="#3B82F6" />
          </linearGradient>
        </defs>
        <rect width="44" height="44" rx="12" fill="url(#amGrad)" />
        <path
          d="M22 10.5C17.3 10.5 13.5 14.3 13.5 19V24.5L11.2 26.8C10.57 27.43 11.02 28.5 11.91 28.5H32.09C32.98 28.5 33.43 27.43 32.8 26.8L30.5 24.5V19C30.5 14.3 26.7 10.5 22 10.5Z"
          fill="white"
        />
        <path
          d="M19 30.5C19.55 32.1 20.68 33.2 22 33.2C23.32 33.2 24.45 32.1 25 30.5H19Z"
          fill="#DBEAFE"
        />
        <circle
          cx="31.5"
          cy="12.5"
          r="6"
          fill="#10B981"
          stroke="#1E40AF"
          strokeWidth="1.6"
        />
        <path
          d="M29 12.6L30.8 14.3L34.2 10.9"
          stroke="white"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {!compact && (
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-extrabold text-slate-900 text-base leading-tight tracking-tight">
              AlertMinder
            </span>
            {badgeText && (
              <span className="px-1.5 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-[#2563EB] text-[9px] font-extrabold uppercase tracking-wider">
                {badgeText}
              </span>
            )}
          </div>
          {showTagline && (
            <div className="text-[11px] text-slate-500 leading-tight font-medium">
              Smart Alerts. Daily Tools.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
