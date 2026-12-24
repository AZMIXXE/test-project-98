import { useEffect, useRef } from 'react';

export function useAutoScroll<T extends HTMLElement>(deps: ReadonlyArray<unknown>) {
  const endRef = useRef<T | null>(null);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    endRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'end',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return endRef;
}
