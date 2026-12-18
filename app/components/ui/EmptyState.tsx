import type { ReactNode } from "react";

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  className = "",
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center py-12 px-6 bg-white border border-dashed border-gray-300 rounded-xl ${className}`.trim()}
    >
      <div
        className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center text-2xl text-gray-400 mb-4"
        aria-hidden="true"
      >
        {icon || (
          <svg
            width="24"
            height="24"
            className="w-6 h-6 text-gray-400"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
          </svg>
        )}
      </div>
      <h4 className="text-sm font-semibold text-gray-900 m-0 mb-1.5">{title}</h4>
      {description && (
        <p className="text-xs text-gray-500 max-w-sm m-0 mb-4 leading-relaxed">
          {description}
        </p>
      )}
      {action && <div>{action}</div>}
    </div>
  );
}
