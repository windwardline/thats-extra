import { buttonPrimary } from "@/components/ui";

export function Unavailable({ retry }: { retry: () => void }) {
  return (
    <div>
      <h1 className="font-display text-3xl font-bold text-bright">This page didn&apos;t load.</h1>
      <p className="mt-2 text-base text-bright">Check your connection, then try again.</p>
      <button type="button" onClick={() => retry()} className={`${buttonPrimary} mt-5 min-h-12 px-5 text-base font-semibold`}>
        Try again
      </button>
    </div>
  );
}
