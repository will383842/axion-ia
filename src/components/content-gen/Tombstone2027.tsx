/**
 * Article retiré, v2027 : mêmes texte et consigne aux moteurs que `Tombstone`, sur l'habillage de la
 * page 404 (`erreur.css`, comme `ActualiteRetiree2027`). Répond 200 par choix (voir
 * `server/content-gen/tombstone.ts`). SERVEUR seulement, français seulement.
 */
import Link from "next/link";

import type { TombstoneProps } from "@/components/content-gen/Tombstone";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { getPathname } from "@/i18n/navigation";

export function Tombstone2027({
  title,
  reason,
  backHref,
  backLabel,
}: Omit<TombstoneProps, "backHref"> & { readonly backHref: "/blog" }) {
  const message =
    reason === "archived"
      ? "Cette ressource a été archivée et n'est plus disponible publiquement."
      : "Cette ressource a été retirée temporairement par notre équipe éditoriale.";
  return (
    <CadrePage2027 cle="erreur">
      <FeuillePage2027 cle="erreur" />
      <meta name="robots" content="noindex, nofollow" />
      <meta httpEquiv="X-Robots-Tag" content="noindex, nofollow" />
      <section className="err-404" aria-labelledby="retiree-titre">
        <div className="p27-in err-hero">
          <p className="err-puce">Ressource indisponible</p>
          <h1 className="p27-h p27-h--1" id="retiree-titre">
            {title}
          </h1>
          <p className="err-appui">{message}</p>
          <p className="err-appui">
            Le lien que vous avez suivi pointe vers un contenu que nous ne maintenons plus. Cette
            URL sera retirée des résultats des moteurs de recherche prochainement.
          </p>
          <div className="err-act">
            <Link
              className="p27-btn"
              href={getPathname({ href: backHref, locale: "fr" })}
              prefetch={false}
            >
              {backLabel} →
            </Link>
          </div>
        </div>
      </section>
    </CadrePage2027>
  );
}
