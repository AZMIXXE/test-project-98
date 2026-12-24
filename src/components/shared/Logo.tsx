import { cn } from '@/src/utils/cn';

interface LogoProps {
  className?: string;
  showMark?: boolean;
}

export function Logo({ className, showMark = true }: LogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 whitespace-nowrap shrink-0', className)}>
      {showMark && (
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <circle cx="9.25" cy="12" r="5.5" stroke="#635BDB" strokeWidth="1.9" />
          <circle cx="14.75" cy="12" r="5.5" stroke="#171923" strokeWidth="1.9" />
        </svg>
      )}
      <span className="text-[15px] font-bold tracking-[0.12em] text-[#171923]">
        STRANGER
      </span>
    </span>
  );
}
