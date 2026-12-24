import { Loader2 } from 'lucide-react';
import { cn } from '@/src/utils/cn';

interface LoadingIndicatorProps {
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function LoadingIndicator({
  label = 'Loading...',
  size = 'md',
  className,
}: LoadingIndicatorProps) {
  const iconSize = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-6 w-6' : 'h-5 w-5';

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn('inline-flex items-center gap-2 text-sm text-[#777B89]', className)}
    >
      <Loader2
        className={cn(iconSize, 'animate-spin text-[#635BDB] motion-reduce:animate-none')}
        aria-hidden="true"
      />
      <span>{label}</span>
    </div>
  );
}
