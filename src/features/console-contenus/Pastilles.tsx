// Pastilles d'un jour (accueil et calendrier) : courtes, pleines pour le publié, pointillées pour
// le prévu, une ligne chacune, au plus `MAX_PASTILLES` puis « +N » qui ouvre la journée.
// Server Component, sans JavaScript : « +N » est un <details>. Apparence seule.

import Link from "next/link";
import type { ElementCalendrier } from "./calendrier-donnees";
import { CLASSE_FAMILLE, LIBELLE_FAMILLE, libelleCourt } from "./famille";
import { lienFiche } from "./liens";

export const MAX_PASTILLES = 3;

const ETAT_TEXTE = { publie: "Publié", a_relire: "À relire", prevu: "Prévu" } as const;

function Pastille({
  e,
  adminPrefix,
  passe,
}: {
  e: ElementCalendrier;
  adminPrefix: string;
  passe: boolean;
}) {
  // Un « prévu » dont le jour est passé n'a pas été écrit : il ne doit plus se lire comme à venir.
  const manque = passe && e.etat === "prevu";
  const etat = manque ? "cc-manque" : e.etat === "publie" ? "cc-pub" : "cc-prevu";
  const classes = `cc-art ${CLASSE_FAMILLE[e.famille]} ${etat}`;
  return (
    <Link href={lienFiche(adminPrefix, e.cle)} className={classes} title={e.titre}>
      <span className="cc-sr">
        {manque ? "Pas écrit" : ETAT_TEXTE[e.etat]} · {LIBELLE_FAMILLE[e.famille]} : {e.titre}
      </span>
      <span aria-hidden="true">
        {manque ? "Pas écrit · " : ""}
        {libelleCourt(e.titre, e.famille)}
      </span>
    </Link>
  );
}

export function Pastilles({
  adminPrefix,
  elements,
  passe = false,
}: {
  adminPrefix: string;
  elements: ReadonlyArray<ElementCalendrier>;
  /** Jour strictement passé (heure de Paris). */
  passe?: boolean;
}) {
  const visibles = elements.slice(0, MAX_PASTILLES);
  const reste = elements.slice(MAX_PASTILLES);
  return (
    <>
      {visibles.map((e) => (
        <Pastille key={e.cle} e={e} adminPrefix={adminPrefix} passe={passe} />
      ))}
      {reste.length > 0 ? (
        <details className="cc-plus">
          <summary>
            +{reste.length}
            <span className="cc-sr"> autres contenus de ce jour</span>
          </summary>
          <div className="cc-plus-liste">
            {reste.map((e) => (
              <Pastille key={e.cle} e={e} adminPrefix={adminPrefix} passe={passe} />
            ))}
          </div>
        </details>
      ) : null}
    </>
  );
}
