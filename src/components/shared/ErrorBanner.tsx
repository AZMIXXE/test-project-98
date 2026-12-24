import { AlertCircle, RotateCcw } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { cn } from '@/src/utils/cn';

interface ErrorBannerProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function ErrorBanner({
  title = 'Connection issue',
  message,
  onRetry,
  retryLabel = 'Try again',
  className,
}: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col gap-3 rounded-xl border border-[#DC4C4C]/25 bg-[#DC4C4C]/[0.04] px-4 py-3 sm:flex-row sm:items-center sm:justify-between',
        className
      )}
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC4C4C]" aria-hidden="true" />
        <div className="text-sm">
          <p className="font-medium text-[#171923]">{title}</p>
          <p className="mt-0.5 text-[#777B89]">{message}</p>
        </div>
      </div>

      {onRetry && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRetry}
          className="self-start sm:self-center"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          {retryLabel}
        </Button>
      )}
    </div>
  );
}
