import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/src/utils/cn';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-xl text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#635BDB] disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
  {
    variants: {
      variant: {
        default: 'bg-[#635BDB] text-white hover:bg-[#5148C7]',
        secondary:
          'bg-[#F8F9FC] text-[#171923] border border-[#E9EAF0] hover:bg-[#EEF0F6]',
        outline:
          'bg-white text-[#171923] border border-[#E9EAF0] hover:bg-[#F8F9FC]',
        ghost: 'text-[#777B89] hover:text-[#171923] hover:bg-[#F8F9FC]',
        danger: 'bg-[#DC4C4C] text-white hover:bg-[#C33B3B]',
        dangerOutline:
          'bg-white text-[#DC4C4C] border border-[#E9EAF0] hover:bg-[#DC4C4C]/5 hover:border-[#DC4C4C]/35',
      },
      size: {
        default: 'h-10 px-4',
        sm: 'h-9 px-3.5 text-xs',
        lg: 'h-12 px-6 text-[15px]',
        icon: 'h-10 w-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export { buttonVariants };
