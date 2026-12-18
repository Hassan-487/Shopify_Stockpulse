import React from "react";
import { Link } from "react-router";

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  backAction?: {
    url?: string;
    onAction?: () => void;
    label?: string;
  };
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  subtitle,
  badge,
  backAction,
  actions,
  className = "",
}: PageHeaderProps) {
  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6 ${className}`.trim()}
    >
      <div className="flex flex-col gap-1">
        {backAction && (
          <div className="mb-1">
            {backAction.url ? (
              <Link
                to={backAction.url}
                className="text-xs text-gray-500 hover:text-gray-900 font-medium inline-flex items-center gap-1 transition-colors"
              >
                ← {backAction.label || "Back"}
              </Link>
            ) : (
              <button
                type="button"
                onClick={backAction.onAction}
                className="text-xs text-gray-500 hover:text-gray-900 font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                ← {backAction.label || "Back"}
              </button>
            )}
          </div>
        )}

        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="text-2xl font-bold tracking-tight text-gray-900 m-0 leading-tight">
            {title}
          </h1>
          {badge}
        </div>

        {subtitle && <p className="text-xs text-gray-500 m-0">{subtitle}</p>}
      </div>

      {actions && (
        <div className="flex items-center gap-2 flex-wrap">{actions}</div>
      )}
    </div>
  );
}
