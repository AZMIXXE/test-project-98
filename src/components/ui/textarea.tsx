import { forwardRef, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/src/utils/cn';

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => {
  return (
    <textarea
      ref={ref}
      className={cn(
        'flex min-h-[84px] w-full resize-none rounded-xl border border-[#E9EAF0] bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#171923] placeholder:text-[#777B89] transition-colors focus-visible:border-[#635BDB] focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-[#F8F9FC] disabled:opacity-60',
        className
      )}
      {...props}
    />
  );
});
Textarea.displayName = 'Textarea';
