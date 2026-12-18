import { Button } from "./Button";

export interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({
  title = "Something went wrong.",
  message = "An unexpected error occurred while communicating with Shopify. Please try again.",
  onRetry,
  className = "",
}: ErrorStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center py-10 px-6 bg-red-50 border border-red-200 rounded-xl ${className}`.trim()}
      role="alert"
    >
      <div className="text-2xl mb-2" aria-hidden="true">
        ⚠️
      </div>
      <h4 className="text-sm font-bold text-red-900 m-0 mb-1">{title}</h4>
      <p className="text-xs text-red-700 max-w-md m-0 mb-4 leading-relaxed">
        {message}
      </p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
