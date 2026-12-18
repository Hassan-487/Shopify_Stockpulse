import React from "react";

export type BadgeTone = "success" | "warning" | "critical" | "info" | "neutral";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  children: React.ReactNode;
  tone?: BadgeTone;
  showDot?: boolean;
  className?: string;
}

export function Badge({
  children,
  tone = "neutral",
  showDot = true,
  className = "",
  ...props
}: BadgeProps) {
  const toneClasses: Record<BadgeTone, { badge: string; dot: string }> = {
    success: {
      badge: "bg-emerald-50 text-emerald-800 border-emerald-200",
      dot: "bg-emerald-600",
    },
    warning: {
      badge: "bg-amber-50 text-amber-800 border-amber-200",
      dot: "bg-amber-500",
    },
    critical: {
      badge: "bg-red-50 text-red-800 border-red-200",
      dot: "bg-red-600",
    },
    info: {
      badge: "bg-sky-50 text-sky-800 border-sky-200",
      dot: "bg-sky-500",
    },
    neutral: {
      badge: "bg-gray-100 text-gray-700 border-gray-200",
      dot: "bg-gray-400",
    },
  };

  const { badge, dot } = toneClasses[tone];

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap leading-tight ${badge} ${className}`.trim()}
      {...props}
    >
      {showDot && (
        <span
          className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${dot}`}
          aria-hidden="true"
        />
      )}
      <span>{children}</span>
    </span>
  );
}
