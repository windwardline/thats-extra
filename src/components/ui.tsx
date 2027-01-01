import Link from "next/link";
import type { ReactNode } from "react";

export function Container({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`mx-auto w-full max-w-6xl px-6 ${className}`}>{children}</div>;
}

/** The first stop for a keyboard: past the menu, to the page. */
export const SkipLink = () => (
  <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-amber-fill focus:px-4 focus:py-3 focus:font-semibold focus:text-on-amber">
    Skip to the page
  </a>
);

/**
 * Single source of truth for button treatments — consumed by the Link-based
 * Button below and by real <button> elements (form submit, print, etc.).
 */
export const buttonBase =
  "inline-flex items-center justify-center gap-2 rounded transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber";
export const buttonPrimary = `${buttonBase} bg-amber-fill text-on-amber hover:bg-amber-fill-hover`;
export const buttonGhost = `${buttonBase} border border-fog/60 text-bright hover:border-bright`;

/** 16px on phones: iPhones zoom the page into anything smaller. */
export const inputClass =
  "w-full min-h-11 rounded border border-fog bg-surface px-3 py-2 text-base sm:text-sm text-bright placeholder:text-fog/80 focus:border-amber focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber aria-invalid:border-amber";
export const labelClass = "mb-1.5 block text-sm font-medium text-bright";

export function Button({
  href,
  variant = "primary",
  children,
}: {
  href: string;
  variant?: "primary" | "ghost";
  children: ReactNode;
}) {
  const styles = variant === "primary" ? buttonPrimary : `${buttonGhost}`;
  return (
    <Link href={href} className={`${styles} min-h-11 px-5 py-2.5 text-base font-semibold`}>
      {children}
    </Link>
  );
}

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: "amber" | "neutral";
  children: ReactNode;
}) {
  const styles =
    tone === "amber"
      ? "border-amber/50 bg-amber/10 text-amber"
      : "border-line bg-surface text-fog";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-sm font-medium ${styles}`}
    >
      {children}
    </span>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded border border-line bg-surface p-6 ${className}`}>
      {children}
    </div>
  );
}

export function SectionHeading({
  title,
  lede,
  as: Heading = "h2",
}: {
  title: string;
  lede?: string;
  /** "h1" for the heading that names the page. */
  as?: "h1" | "h2";
}) {
  return (
    <div className="max-w-2xl">
      <Heading className="font-display text-4xl font-bold leading-[1.05] tracking-[-0.01em] text-bright sm:text-5xl">
        {title}
      </Heading>
      {lede ? <p className="mt-4 text-base leading-relaxed text-fog sm:text-lg sm:leading-relaxed">{lede}</p> : null}
    </div>
  );
}
