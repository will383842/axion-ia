// Liste des phrases en doute d'une fiche de relecture. Texte rendu par React (échappé), jamais en HTML.

import type { PointEnDoute } from "./points-en-doute";

export function PointsEnDoute({
  points,
  notes,
}: {
  points: ReadonlyArray<PointEnDoute>;
  /** Notes de relecture déjà nettoyées ; absentes si l'écran les montre ailleurs. */
  notes?: string | undefined;
}) {
  if (points.length === 0 && !notes) return null;
  return (
    <section aria-label="Points à vérifier">
      <h2 className="admin-h2">Points à vérifier</h2>
      {points.length > 0 ? (
        <ul>
          {points.map((p, i) => (
            <li key={i}>
              {p.phrase ? <q>{p.phrase}</q> : null}
              {p.phrase ? " : " : null}
              {p.motif}
            </li>
          ))}
        </ul>
      ) : null}
      {notes ? <p className="whitespace-pre-wrap">Note de relecture : {notes}</p> : null}
    </section>
  );
}
