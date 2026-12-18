export interface LoadingStateProps {
  message?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function LoadingState({
  message = "Loading ShopAway data...",
  size = "md",
  className = "",
}: LoadingStateProps) {
  const spinnerSize =
    size === "lg" ? "w-8 h-8 border-3" : size === "sm" ? "w-4 h-4 border-2" : "w-5 h-5 border-2";
  const pixelSize = size === "lg" ? 32 : size === "sm" ? 16 : 20;

  return (
    <div
      className={`flex flex-col items-center justify-center py-12 px-6 gap-3 text-gray-500 ${className}`.trim()}
      role="status"
    >
      <span
        className={`inline-block border-current border-t-transparent rounded-full animate-spin text-[#008060] ${spinnerSize}`}
        style={{ width: `${pixelSize}px`, height: `${pixelSize}px` }}
        aria-hidden="true"
      />
      <span className="text-xs font-medium text-gray-600">{message}</span>
    </div>
  );
}
