import React from "react";

export interface PageContainerProps
  extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  maxWidth?: string | number;
  className?: string;
}

export function PageContainer({
  children,
  maxWidth,
  className = "",
  style,
  ...props
}: PageContainerProps) {
  return (
    <div
      className={`max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 sm:py-6 ${className}`.trim()}
      style={{
        ...(maxWidth ? { maxWidth } : {}),
        ...style,
      }}
      {...props}
    >
      {children}
    </div>
  );
}
