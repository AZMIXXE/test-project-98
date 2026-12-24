import type { ReactNode } from 'react';
import { cn } from '@/src/utils/cn';

interface PrivacyCardProps {
  icon: ReactNode;
  title: string;
  description: string;
  className?: string;
}

export function PrivacyCard({
  icon,
  title,
  description,
  className,
}: PrivacyCardProps) {
  return (
    <div
      className={cn(
        'flex flex-col gap-3 rounded-2xl border border-[#E9EAF0] bg-[#F8F9FC] p-6',
        className
      )}
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E9EAF0] bg-white text-[#635BDB]">
        {icon}
      </div>
      <h3 className="mt-1 text-base font-semibold tracking-tight text-[#171923]">
        {title}
      </h3>
      <p className="text-sm leading-relaxed text-[#777B89]">{description}</p>
    </div>
  );
}
