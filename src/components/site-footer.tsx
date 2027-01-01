import Link from "next/link";
import { ThemeLamp } from "@/components/theme-lamp";
import { Container } from "@/components/ui";
import { Wordmark } from "@/components/wordmark";
import { FOOTER_NAV } from "@/lib/nav";
import { helpMailto } from "@/lib/site";

const link = "inline-flex min-h-11 items-center text-base text-bright underline-offset-4 hover:underline";

export function SiteFooter() {
  return (
    <footer className="print-hidden border-t border-line">
      <Container className="flex flex-wrap items-start justify-between gap-x-12 gap-y-6 py-10">
        <div>
          <Wordmark />
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-fog">
            For electrical and HVAC subcontractors. Designed and built by{" "}
            <a href="https://windwardline.com" className="text-bright underline underline-offset-2">
              Windward Line
            </a>
            .
          </p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6">
          {FOOTER_NAV.map((item) => (
            <Link key={item.href} href={item.href} className={link}>
              {item.label}
            </Link>
          ))}
          <a href="https://github.com/windwardline/thats-extra" className={link}>
            Source
          </a>
          <a href={helpMailto("Help")} className={link}>
            Email us
          </a>
        </nav>
        <ThemeLamp />
      </Container>
    </footer>
  );
}
