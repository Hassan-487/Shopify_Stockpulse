import type { ReactNode, KeyboardEvent } from "react";

export interface StatCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  icon?: ReactNode;
  iconBg?: string;
  iconColor?: string;
  trend?: {
    value: string;
    isPositive?: boolean;
  };
  onClick?: () => void;
  className?: string;
}

export function StatCard({
  label,
  value,
  subtext,
  icon,
  iconBg = "bg-gray-50",
  iconColor = "text-gray-600",
  trend,
  onClick,
  className = "",
}: StatCardProps) {
  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (onClick && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      onClick();
    }
  };

  return (
    <div
      className={`bg-white border border-gray-200 rounded-xl p-5 flex items-start justify-between shadow-xs transition-all ${
        onClick ? "cursor-pointer hover:-translate-y-0.5 hover:shadow-sm" : ""
      } ${className}`.trim()}
      onClick={onClick}
      onKeyDown={onClick ? handleKeyDown : undefined}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
    >
      <div className="flex flex-col">
        <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
          {label}
        </span>
        <span className="text-2xl font-bold text-gray-900 tracking-tight mt-1">
          {value}
        </span>
        {(subtext || trend) && (
          <div className="text-xs text-gray-500 mt-1 flex items-center gap-1">
            {trend && (
              <span
                className={`font-semibold ${
                  trend.isPositive ? "text-emerald-700" : "text-red-700"
                }`}
              >
                {trend.isPositive ? "↑ " : "↓ "}
                {trend.value}
              </span>
            )}
            {subtext && <span>{subtext}</span>}
          </div>
        )}
      </div>

      {icon && (
        <div
          className={`w-10 h-10 rounded-lg flex items-center justify-center text-lg flex-shrink-0 ${iconBg} ${iconColor}`}
        >
          {icon}
        </div>
      )}
    </div>
  );
}
