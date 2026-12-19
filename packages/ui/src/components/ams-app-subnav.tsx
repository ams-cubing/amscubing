import type { Route } from "next";
import Link from "next/link";

/** Secondary bar under the AMS header with the app name and its own sections. */
export function AmsAppSubnav({
  title,
  href = "/",
  label,
  links,
}: {
  title: string;
  href?: string;
  label: string;
  links: { label: string; href: string }[];
}) {
  return (
    <div className="ams-heading border-b border-ams-navy/10 bg-white text-xs text-ams-navy">
      <div className="ams-container flex max-w-295 flex-wrap items-center justify-between gap-x-5 gap-y-3 py-4.5">
        <Link href={href as Route} className="shrink-0 font-bold text-ams-red">
          {title}
        </Link>
        <nav
          aria-label={label}
          className="-mx-1 flex min-w-0 max-w-full gap-x-5 overflow-x-auto px-1 sm:flex-wrap sm:gap-x-6 sm:gap-y-2"
        >
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href as Route}
              className="shrink-0 whitespace-nowrap transition-colors hover:text-ams-red"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
