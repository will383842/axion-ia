// Liste « Points à vérifier » d'une fiche : à corriger, puis à lire ; l'exemple inventé, les phrases
// non examinées et l'historique sont repliés. Texte rendu par React (échappé), jamais en HTML.

import type { PointEnDoute } from "./points-en-doute";

const REPLI = "min-h-11 cursor-pointer py-2";

function Ligne({ p }: { p: PointEnDoute }) {
  return (
    <li>
      <strong>{p.motif}</strong>
      {p.phrase ? (
        <>
          {" : "}
          <q>{p.phrase}</q>
        </>
      ) : null}
    </li>
  );
}

const Lignes = ({ points }: { points: ReadonlyArray<PointEnDoute> }) => (
  <ul>
    {points.map((p, i) => (
      <Ligne key={i} p={p} />
    ))}
  </ul>
);

export function PointsEnDoute({
  points,
  notes,
  historique = [],
}: {
  points: ReadonlyArray<PointEnDoute>;
  /** Notes de relecture déjà nettoyées ; absentes si l'écran les montre ailleurs. */
  notes?: string | undefined;
  /** Corrections déjà faites à la main (`separerNotes`). */
  historique?: ReadonlyArray<string> | undefined;
}) {
  if (points.length === 0 && !notes && historique.length === 0) return null;
  const du = (g: PointEnDoute["groupe"]) => points.filter((p) => (p.groupe ?? "lire") === g);
  const bloquants = du("bloque");
  const inconnu = du("inconnu");
  const aLire = du("lire");
  const exemple = du("exemple");
  const nonExaminees = du("non_examinee");
  const montants = exemple.reduce((n, p) => n + (p.montants ?? 1), 0);
  const s = (n: number) => (n > 1 ? "s" : "");
  return (
    <section aria-label="Points à vérifier" className="[overflow-wrap:anywhere]">
      <h2 className="admin-h2">Points à vérifier</h2>
      {bloquants.length > 0 ? (
        <>
          <h3>À corriger avant de publier</h3>
          <p>
            À corriger avant d&apos;approuver : « Approuver » refuse tant que ces points restent.
          </p>
          <Lignes points={bloquants} />
        </>
      ) : null}
      {inconnu.map((p, i) => (
        <p key={i} role="status">
          {p.motif}.
        </p>
      ))}
      {bloquants.length === 0 && inconnu.length === 0 && points.length > 0 ? (
        <p>Rien ne bloque l&apos;approbation.</p>
      ) : null}
      {aLire.length + exemple.length + nonExaminees.length > 0 ? <h3>À lire</h3> : null}
      {aLire.length > 0 ? <Lignes points={aLire} /> : null}
      {exemple.length > 0 ? (
        <details>
          <summary className={REPLI}>
            Chiffres de l&apos;exemple inventé : {montants} montant{s(montants)}, sans rapport avec
            vos tarifs
          </summary>
          <Lignes points={exemple} />
        </details>
      ) : null}
      {nonExaminees.length > 0 ? (
        <details>
          <summary className={REPLI}>
            {nonExaminees.length} phrase{s(nonExaminees.length)} que la vérification n&apos;a pas
            examinée{s(nonExaminees.length)}
          </summary>
          <ul>
            {nonExaminees.map((p, i) => (
              <li key={i}>{p.phrase ? <q>{p.phrase}</q> : p.motif}</li>
            ))}
          </ul>
        </details>
      ) : null}
      {notes ? <p className="whitespace-pre-wrap">Note de relecture : {notes}</p> : null}
      {historique.length > 0 ? (
        <details>
          <summary className={REPLI}>
            Historique : {historique.length} correction{s(historique.length)} à la main
          </summary>
          <ul>
            {historique.map((h, i) => (
              <li key={i} className="whitespace-pre-wrap">
                {h}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
