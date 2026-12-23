import Link from "next/link";
import type { ReactNode } from "react";
import { PREMIER_CONTACT } from "@/content/offre";
import { RDV } from "@/components/nav/v2027/nav-registre";

/**
 * Bouton « Réserver un appel » : adresse et libellé viennent du registre (`RDV`), la micro-ligne de `PREMIER_CONTACT`.
 * `prefetch={false}` : une seule adresse d'appel préchargée par page. `depuis` = origine du clic (`?depuis=`).
 */
export function BoutonAppel({
  depuis,
  micro = false,
  classe = "p27-btn",
  fleche,
}: {
  depuis: string;
  micro?: boolean;
  /** Classe du lien : `btn-p` pour les pages qui reprennent le bouton de la maquette. */
  classe?: string;
  /** Flèche posée après le libellé (maquette). */
  fleche?: ReactNode;
}) {
  const href = `/fr${RDV.href}?depuis=${encodeURIComponent(depuis)}`;
  return (
    <>
      <Link href={href} prefetch={false} className={classe}>
        {RDV.fr}
        {fleche ? <> {fleche}</> : null}
      </Link>
      {micro ? (
        <p className="p27-micro">
          {PREMIER_CONTACT[0]?.toUpperCase()}
          {PREMIER_CONTACT.slice(1)}
        </p>
      ) : null}
    </>
  );
}
