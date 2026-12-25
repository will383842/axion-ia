// Pastilles d'un jour (accueil et calendrier) : courtes, pleines pour le publié, pointillées pour
// le prévu, une ligne chacune, au plus `MAX_PASTILLES` puis « +N » qui ouvre la journée.
// Server Component, sans JavaScript : « +N » est un <details>. Apparence seule.

import Link from "next/link";
import type { ElementCalendrier } from "./calendrier-donnees";
import { CLASSE_FAMILLE, LIBELLE_FAMILLE, libelleCourt } from "./famille";
import { lienFiche } from "./liens";

export const MAX_PASTILLES = 3;

const ETAT_TEXTE = { publie: "Publié", a_relire: "À relire", prevu: "Prévu" } as const;

function Pastille({ e, adminPrefix }: { e: ElementCalendrier; adminPrefix: string }) {
  const classes = `cc-art ${CLASSE_FAMILLE[e.famille]} ${e.etat === "publie" ? "cc-pub" : "cc-prevu"}`;
  return (
    <Link href={lienFiche(adminPrefix, e.cle)} className={classes} title={e.titre}>
      <span className="cc-sr">
        {ETAT_TEXTE[e.etat]} · {LIBELLE_FAMILLE[e.famille]} : {e.titre}
      </span>
      <span aria-hidden="true">{libelleCourt(e.titre, e.famille)}</span>
    </Link>
  );
}

export function Pastilles({
  adminPrefix,
  elements,
}: {
  adminPrefix: string;
  elements: ReadonlyArray<ElementCalendrier>;
}) {
  const visibles = elements.slice(0, MAX_PASTILLES);
  const reste = elements.slice(MAX_PASTILLES);
  return (
    <>
      {visibles.map((e) => (
        <Pastille key={e.cle} e={e} adminPrefix={adminPrefix} />
      ))}
      {reste.length > 0 ? (
        <details className="cc-plus">
          <summary>
            +{reste.length}
            <span className="cc-sr"> autres contenus de ce jour</span>
          </summary>
          <div className="cc-plus-liste">
            {reste.map((e) => (
              <Pastille key={e.cle} e={e} adminPrefix={adminPrefix} />
            ))}
          </div>
        </details>
      ) : null}
    </>
  );
}
