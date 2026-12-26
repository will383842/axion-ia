/**
 * Actualité retirée, v2027 : l'habillage de la page 404 (`erreur.css`), sans les tuiles. Le « noindex »
 * vient des métadonnées de la page ; le code 410 d'un contenu archivé est posé par le proxy
 * (voir `lib/content/articles-retires-edge.ts`). SERVEUR seulement.
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { getPathname } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";

export function ActualiteRetiree2027({
  titre,
  raison,
  locale,
}: {
  titre: string;
  raison: "archived" | "rolled_back";
  locale: Locale;
}) {
  return (
    <CadrePage2027 cle="erreur">
      <FeuillePage2027 cle="erreur" />
      <section className="err-404" aria-labelledby="retiree-titre">
        <div className="p27-in err-hero">
          <p className="err-puce">
            {raison === "archived" ? "Actualité archivée" : "Actualité retirée"}
          </p>
          <h1 className="p27-h p27-h--1" id="retiree-titre">
            {titre}
          </h1>
          <p className="err-appui">
            {raison === "archived"
              ? "Cette actualité n’est plus en ligne."
              : "Cette actualité a été retirée pour le moment."}{" "}
            Les plus récentes sont sur la page Actualités.
          </p>
          <div className="err-act">
            <Link
              className="p27-btn"
              href={getPathname({ href: "/actualites", locale })}
              prefetch={false}
            >
              Voir les actualités récentes
            </Link>
            <Link
              className="err-contour"
              href={getPathname({ href: "/contact", locale })}
              prefetch={false}
            >
              Nous écrire
            </Link>
          </div>
        </div>
      </section>
    </CadrePage2027>
  );
}
