"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Reveals on first contact. A percentage threshold is unreachable for a block
 * several screens tall, and would leave it invisible on a phone.
 */
export const REVEAL_OBSERVER: IntersectionObserverInit = {
  threshold: 0,
  rootMargin: "0px 0px -8% 0px",
};

/**
 * Adds `is-visible` when the element scrolls into view; globals.css owns the
 * transition, and hides nothing without scripting, in print, or when the visitor
 * prefers reduced motion.
 */
export function Reveal({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        }
      },
      REVEAL_OBSERVER,
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={`reveal ${className}`}>
      {children}
    </div>
  );
}
