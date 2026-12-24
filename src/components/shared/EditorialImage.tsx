import { useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { cn } from '@/src/utils/cn';

interface EditorialImageProps {
  src: string;
  alt: string;
  fallbackLabel: string;
  className?: string;
  imgClassName?: string;
}

export function EditorialImage({
  src,
  alt,
  fallbackLabel,
  className,
  imgClassName,
}: EditorialImageProps) {
  const [hasError, setHasError] = useState(false);

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border border-[#E9EAF0] bg-[#F8F9FC]',
        className
      )}
    >
      {hasError ? (
        <div className="flex h-full min-h-[260px] w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#F8F9FC] via-white to-[#635BDB]/[0.06] p-8 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E9EAF0] bg-white text-[#635BDB]">
            <MessageSquare className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="text-sm font-medium text-[#777B89]">{fallbackLabel}</p>
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setHasError(true)}
          className={cn('h-full w-full object-cover', imgClassName)}
        />
      )}
    </div>
  );
}
