import type { ReactNode } from "react";

import { ADRESSE_CONTACT } from "../textes";

/** Lien discret « Besoin d'aide ? » ou « Nous écrire » : 48 px de haut. */
export function LienDiscret({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className="text-terracotta-deep inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4"
    >
      {children}
    </a>
  );
}

export const MAILTO_CONTACT = `mailto:${ADRESSE_CONTACT}`;
