import React from "react";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  interactive?: boolean;
  className?: string;
}

export function Card({
  children,
  interactive = false,
  className = "",
  ...props
}: CardProps) {
  return (
    <div
      className={`bg-white border border-gray-200 rounded-xl shadow-xs overflow-hidden transition-all ${
        interactive ? "hover:border-gray-300 hover:shadow-sm" : ""
      } ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}

export interface CardHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export function CardHeader({
  children,
  actions,
  className = "",
  ...props
}: CardHeaderProps) {
  return (
    <div
      className={`px-5 py-4 border-b border-gray-200 flex items-center justify-between gap-3 ${className}`.trim()}
      {...props}
    >
      <div>{children}</div>
      {actions && <div>{actions}</div>}
    </div>
  );
}

export function CardTitle({
  children,
  className = "",
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={`text-sm font-semibold text-gray-900 m-0 ${className}`.trim()}
      {...props}
    >
      {children}
    </h3>
  );
}

export function CardDescription({
  children,
  className = "",
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={`text-xs text-gray-500 mt-1 mb-0 ${className}`.trim()}
      {...props}
    >
      {children}
    </p>
  );
}

export function CardContent({
  children,
  className = "",
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`p-5 ${className}`.trim()} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({
  children,
  className = "",
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`px-5 py-3.5 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-2 ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}
