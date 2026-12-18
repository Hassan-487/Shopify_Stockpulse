import { Button } from "./Button";

export interface PaginationProps {
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  onNextPage?: () => void;
  onPreviousPage?: () => void;
  isLoading?: boolean;
  infoText?: string;
  className?: string;
}

export function Pagination({
  hasNextPage,
  hasPreviousPage,
  onNextPage,
  onPreviousPage,
  isLoading = false,
  infoText,
  className = "",
}: PaginationProps) {
  return (
    <div
      className={`flex items-center justify-between px-5 py-3.5 bg-white border-t border-gray-200 text-xs text-gray-500 rounded-b-xl ${className}`.trim()}
    >
      <div>{infoText || "Cursor-based pagination"}</div>

      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={!hasPreviousPage || isLoading}
          onClick={onPreviousPage}
          leftIcon={<span>←</span>}
        >
          Previous
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={!hasNextPage || isLoading}
          onClick={onNextPage}
          rightIcon={<span>→</span>}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
