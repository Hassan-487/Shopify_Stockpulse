import React from "react";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "destructive"
  | "ghost";

export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "variant"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  className?: string;
}

export function Button({
  children,
  variant = "secondary",
  size = "md",
  isLoading = false,
  leftIcon,
  rightIcon,
  className = "",
  disabled,
  ...props
}: ButtonProps) {
  const variantClasses: Record<ButtonVariant, string> = {
    primary:
      "bg-[#008060] hover:bg-[#006e52] active:bg-[#005a43] text-white border-transparent shadow-xs focus:ring-[#008060]",
    secondary:
      "bg-white hover:bg-gray-50 active:bg-gray-100 text-gray-800 border-gray-300 shadow-xs focus:ring-gray-400",
    outline:
      "bg-transparent hover:bg-gray-100 text-gray-800 border-gray-300 focus:ring-gray-400",
    destructive:
      "bg-red-600 hover:bg-red-700 active:bg-red-800 text-white border-transparent shadow-xs focus:ring-red-500",
    ghost:
      "bg-transparent hover:bg-gray-100 text-gray-600 hover:text-gray-900 border-transparent focus:ring-gray-300",
  };

  const sizeClasses: Record<ButtonSize, string> = {
    sm: "px-2.5 py-1 text-xs gap-1.5 rounded-md",
    md: "px-3.5 py-1.5 text-xs font-medium gap-2 rounded-md",
    lg: "px-4 py-2 text-sm font-medium gap-2.5 rounded-lg",
  };

  return (
    <button
      className={`inline-flex items-center justify-center border font-medium cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none whitespace-nowrap ${variantClasses[variant]} ${sizeClasses[size]} ${className}`.trim()}
      disabled={disabled || isLoading}
      aria-busy={isLoading}
      {...props}
    >
      {isLoading ? (
        <span
          className="inline-block w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin"
          aria-hidden="true"
        />
      ) : (
        leftIcon
      )}
      <span>{children}</span>
      {!isLoading && rightIcon}
    </button>
  );
}
