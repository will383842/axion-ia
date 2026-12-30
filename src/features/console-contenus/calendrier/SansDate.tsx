// Groupe « sans date », sous la grille du calendrier : les titres prévus dont le jour n'est pas fixé
// tant que le rythme de publication est éteint. Server Component, sans JavaScript (<details>).

import Link from "next/link";
import type { ElementCalendrier } from "../calendrier-donnees";
import { CLASSE_FAMILLE } from "../famille";
import { lienFiche } from "../liens";
import "./calendrier.css";

export function SansDate({
  adminPrefix,
  elements,
}: {
  adminPrefix: string;
  elements: ReadonlyArray<ElementCalendrier>;
}) {
  const n = elements.length;
  if (n === 0) return null;
  return (
    <details className="cc-sansdate">
      <summary>
        Sans date : {n} titre{n > 1 ? "s" : ""}
      </summary>
      <p className="cc-date">
        Le rythme de publication est éteint : ces titres n’ont pas encore de jour. Cliquez un titre
        pour lui en donner un ou le lire.
      </p>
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
    </details>
  );
}
