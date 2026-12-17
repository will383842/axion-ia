import Link from "next/link";
import { PREMIER_CONTACT } from "@/content/offre";
import { RDV } from "@/components/nav/v2027/nav-registre";

/**
 * Bouton « Réserver un appel » : adresse et libellé viennent du registre (`RDV`), la micro-ligne de `PREMIER_CONTACT`.
 * `prefetch={false}` : une seule adresse d'appel préchargée par page. `depuis` = origine du clic (`?depuis=`).
 */
export function BoutonAppel({ depuis, micro = false }: { depuis: string; micro?: boolean }) {
  const href = `/fr${RDV.href}?depuis=${encodeURIComponent(depuis)}`;
  return (
    <>
      <Link href={href} prefetch={false} className="p27-btn">
        {RDV.fr}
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
