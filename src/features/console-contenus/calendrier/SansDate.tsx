// Groupe « sans date », sous la grille du calendrier : les titres de la liste prioritaire, qui
// partent dans l'ordre de la liste et n'ont pas de jour. Server Component, sans JavaScript
// (<details>) : replié, 20 titres, puis « Voir tout ».

import Link from "next/link";
import type { ElementCalendrier } from "../calendrier-donnees";
import { CLASSE_FAMILLE } from "../famille";
import { lienFiche } from "../liens";
import "./calendrier.css";

const VISIBLES = 20;

function Liste({
  adminPrefix,
  elements,
}: {
  adminPrefix: string;
  elements: ReadonlyArray<ElementCalendrier>;
}) {
  return (
    <ul>
      {elements.map((e) => (
        <li key={e.cle}>
          <Link
            href={lienFiche(adminPrefix, e.cle)}
            className={`cc-art ${CLASSE_FAMILLE[e.famille]} cc-prevu`}
          >
            {e.titre}
            {e.etat === "a_relire" ? " (à relire)" : ""}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function SansDate({
  adminPrefix,
  elements,
  rythme,
}: {
  adminPrefix: string;
  elements: ReadonlyArray<ElementCalendrier>;
  /** État du rythme (plan), lu par la page. */
  rythme?: "allume" | "eteint" | "inconnu" | undefined;
}) {
  const n = elements.length;
  if (n === 0) return null;
  const reste = elements.slice(VISIBLES);
  return (
    <details className="cc-sansdate">
      <summary>
        Sans date : {n} titre{n > 1 ? "s. Ils partiront" : ". Il partira"} dans l’ordre de la liste.
      </summary>
      {rythme === "eteint" ? (
        <p className="cc-meta">
          Le rythme est éteint : rien ne partira tant qu’il n’est pas rallumé.
        </p>
      ) : null}
      {rythme === "inconnu" ? <p className="cc-meta">État du rythme indisponible.</p> : null}
      <Liste adminPrefix={adminPrefix} elements={elements.slice(0, VISIBLES)} />
      {reste.length > 0 ? (
        <details>
          <summary>Voir tout</summary>
          <Liste adminPrefix={adminPrefix} elements={reste} />
        </details>
      ) : null}
    </details>
  );
}
