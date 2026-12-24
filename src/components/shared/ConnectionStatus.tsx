import { AlertCircle, CheckCircle2, Loader2, RefreshCw, XCircle } from 'lucide-react';
import { STATUS_META } from '@/src/config/app';
import type { MatchStatus } from '@/src/types/chat';
import { cn } from '@/src/utils/cn';

interface ConnectionStatusProps {
  status: MatchStatus;
  labelOverride?: string;
  compact?: boolean;
  className?: string;
}

export function ConnectionStatus({
  status,
  labelOverride,
  compact = false,
  className,
}: ConnectionStatusProps) {
  const label = labelOverride ?? (compact ? STATUS_META[status].shortLabel : STATUS_META[status].label);

  const toneClass =
    status === 'connected'
      ? 'text-[#16A36A]'
      : status === 'failed'
        ? 'text-[#DC4C4C]'
        : status === 'reconnecting'
          ? 'text-[#C97A10]'
          : status === 'searching' || status === 'connecting' || status === 'match_found'
            ? 'text-[#635BDB]'
            : 'text-[#777B89]';

  return (
    <span
      role="status"
      aria-live="polite"
      className={cn(
        'inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0',
        toneClass,
        className
      )}
    >
      {status === 'connected' && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      {(status === 'searching' || status === 'connecting' || status === 'match_found') && (
        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      )}
      {status === 'reconnecting' && (
        <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      )}
      {status === 'failed' && <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      {(status === 'cancelled' || status === 'idle') && (
        <XCircle className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
      )}
      <span>{label}</span>
    </span>
  );
}
