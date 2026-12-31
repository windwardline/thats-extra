/** Three copies of one ticket, and the name. */
export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display text-xl font-bold leading-none text-bright ${className}`}>
      <svg viewBox="0 0 26 26" className="size-6 shrink-0" aria-hidden>
        <rect x="8" y="8" width="16" height="17" rx="1.5" fill="#f3a9b3" />
        <rect x="5" y="5" width="16" height="17" rx="1.5" fill="#f5c93a" />
        <rect x="2" y="2" width="16" height="17" rx="1.5" fill="#fff" stroke="#1a2225" strokeWidth="1.6" />
        <path d="M5.5 7.5h9M5.5 11h9M5.5 14.5h5" stroke="#1d3d9c" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      That&apos;s Extra
    </span>
  );
}
