"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { startTransition, useLayoutEffect, useRef, type ComponentProps } from "react";
import { lens } from "@/lib/lens";

// A page change is over when the new address has been shown.
let arrived: (() => void) | null = null;
export function LensPages() {
  const path = usePathname();
  useLayoutEffect(() => { arrived?.(); arrived = null; }, [path]);
  return null;
}

/** A link to another TAIZU page. The page opens inside a drop of glass. */
export default function LensLink({ href, ...rest }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const router = useRouter();
  const link = useRef<HTMLAnchorElement>(null);
  return (
    <Link
      ref={link}
      href={href}
      onNavigate={(e) => {
        if (href === window.location.pathname) return;
        e.preventDefault();
        lens(() => new Promise<void>((done) => {
          arrived = done;
          startTransition(() => router.push(href));
          setTimeout(done, 1500); // a slow connection: don't hold the page still for longer
        }), link.current);
      }}
      {...rest}
    />
  );
}
