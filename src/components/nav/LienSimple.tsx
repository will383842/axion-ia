// Lien interne rendu par un <a> serveur, pour les longues listes (H7 L3). Le `Link` client écrit ses
// propriétés dans le flux de la page pour CHAQUE lien et précharge les pages visées.
// Le chemin reste localisé comme avec `Link` (`getPathname`).

import type { AnchorHTMLAttributes } from "react";
import { getPathname } from "@/i18n/navigation";

type Destination = Parameters<typeof getPathname>[0];

export function LienSimple({
  href,
  locale,
  ...attributs
}: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  readonly href: Destination["href"];
  readonly locale: Destination["locale"];
}) {
  return <a {...attributs} href={getPathname({ href, locale })} />;
}
