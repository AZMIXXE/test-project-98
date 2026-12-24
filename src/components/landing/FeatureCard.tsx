import type { ReactNode } from 'react';
import { cn } from '@/src/utils/cn';

interface FeatureCardProps {
  stepNumber: string;
  title: string;
  description: string;
  icon?: ReactNode;
  className?: string;
}

export function FeatureCard({
  stepNumber,
  title,
  description,
  icon,
  className,
}: FeatureCardProps) {
  return (
    <article
      className={cn(
        'flex flex-col justify-between rounded-2xl border border-[#E9EAF0] bg-white p-6 transition-colors duration-200 hover:border-[#D4D7E2]',
        className
      )}
    >
      <div className="flex items-center justify-between gap-4">
        <span className="font-mono text-xs font-medium text-[#635BDB] tabular-nums">
          {stepNumber}
        </span>
        {icon && <span className="text-[#777B89]">{icon}</span>}
      </div>

      <div className="mt-8">
        <h3 className="text-lg font-semibold tracking-tight text-[#171923]">
          {title}
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-[#777B89]">
          {description}
        </p>
      </div>
    </article>
  );
}
