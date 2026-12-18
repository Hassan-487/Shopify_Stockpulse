import React from "react";

export type BannerTone = "info" | "success" | "warning" | "critical";

export interface BannerProps {
  title?: string;
  children: React.ReactNode;
  tone?: BannerTone;
  icon?: React.ReactNode;
  onDismiss?: () => void;
  className?: string;
}

export function Banner({
  title,
  children,
  tone = "info",
  icon,
  onDismiss,
  className = "",
}: BannerProps) {
  const toneClasses: Record<BannerTone, string> = {
    info: "bg-sky-50 border-sky-200 text-sky-900",
    success: "bg-emerald-50 border-emerald-200 text-emerald-900",
    warning: "bg-amber-50 border-amber-200 text-amber-900",
    critical: "bg-red-50 border-red-200 text-red-900",
  };

  const defaultIcons: Record<BannerTone, string> = {
    info: "ℹ️",
    success: "✅",
    warning: "⚠️",
    critical: "🚨",
  };

  return (
    <div
      className={`flex items-start gap-3 p-3.5 rounded-lg border text-xs leading-normal mb-5 ${toneClasses[tone]} ${className}`.trim()}
      role={tone === "critical" ? "alert" : "status"}
    >
      <div className="text-base flex-shrink-0 mt-0.5" aria-hidden="true">
        {icon || defaultIcons[tone]}
      </div>
      <div className="flex-1">
        {title && <h5 className="font-semibold text-xs m-0 mb-0.5">{title}</h5>}
        <div className="opacity-95">{children}</div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="text-inherit opacity-60 hover:opacity-100 cursor-pointer px-1.5 py-0.5 text-sm"
          aria-label="Dismiss banner"
        >
          ✕
        </button>
      )}
    </div>
  );
}
