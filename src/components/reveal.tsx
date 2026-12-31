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
 * Fades a block in as it scrolls into view. Only a block still below the screen
 * when the script starts is marked `is-waiting`; globals.css owns the motion.
 * Without the script nothing is ever hidden.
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
    if (!el || el.getBoundingClientRect().top < window.innerHeight) return;
    el.classList.add("is-waiting");
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.remove("is-waiting");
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
