"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { PLACE_EVENT, placeHref, readPlace, type Place } from "./device";

export function usePlace(): Place | null {
  const [place, setPlace] = useState<Place | null>(null);
  useEffect(() => {
    const sync = () => setPlace(readPlace());
    sync();
    window.addEventListener(PLACE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(PLACE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return place;
}

export function YoursLink({ className, children, ...rest }: { className?: string; children: ReactNode } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href">) {
  const place = usePlace();
  return (
    <Link className={className} href={placeHref(place)} {...rest}>
      {children}
    </Link>
  );
}
