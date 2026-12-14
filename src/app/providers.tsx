"use client";

import Link from "next/link";
import { ArcProvider, type ArcLinkProps } from "@/components/arc/lib/arc-provider";

function NextArcLink(props: ArcLinkProps) {
  return <Link {...props} />;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return <ArcProvider link={NextArcLink}>{children}</ArcProvider>;
}
