// Les barres d'un mois : un graphique de barres verticales, et son tableau équivalent
// pour les lecteurs d'écran. Composant SERVEUR (aucun JavaScript envoyé au navigateur).
//
// Extrait de la page « Mes statistiques » pour servir aussi au mini-graphique de
// l'accueil. Le composant ne calcule RIEN : `max` vient de l'appelant, et chaque mois
// est dessiné pour lui-même. Aucun classement, aucune mise en regard entre apporteurs,
// aucun objectif, aucune comparaison d'un mois à l'autre.

import { montantSigne, type MoisStats } from "@/features/apporteurs-reseau/stats-espace";

/** Ce que la barre mesure : les versements en euros, ou le nombre d'entreprises. */
export type ValeurBarre = "verseCents" | "declarees";

const euros = (cents: number) =>
  `${(cents / 100).toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;

/** Sans mouvement : un tiret, jamais « 0 € ». Sinon le net, « moins … » s'il est négatif. */
const montant = (m: MoisStats) =>
  m.verseCents === 0 && !m.reprisesCents ? "—" : montantSigne(m.verseCents, euros);

/** Le texte lu par les lecteurs d'écran pour un mois donné. */
function texteDuMois(m: MoisStats, valeur: ValeurBarre): string {
  return valeur === "verseCents"
    ? montant(m)
    : `${m.declarees} déclarée${m.declarees > 1 ? "s" : ""}`;
}

/** L'en-tête de colonne du tableau, selon ce que la barre mesure. */
const COLONNE: Record<ValeurBarre, string> = {
  verseCents: "Montant versé",
  declarees: "Entreprises déclarées",
};

/** Le titre du tableau caché : ce que les barres mesurent, mois par mois. */
const TITRE: Record<ValeurBarre, string> = {
  verseCents: "Commissions versées par mois",
  declarees: "Entreprises déclarées par mois",
};

export function BarresMois({
  mois,
  valeur,
  max,
  couleur,
}: {
  mois: MoisStats[];
  valeur: ValeurBarre;
  max: number;
  couleur: string;
}): React.JSX.Element {
  return (
    <>
      <ol className="grid h-48 auto-cols-fr grid-flow-col items-end gap-2">
        {mois.map((m) => {
          const n = m[valeur];
          const hauteur = max ? Math.round((Math.abs(n) / max) * 100) : 0;
          const texte = texteDuMois(m, valeur);
          return (
            <li
              key={m.cle}
              className="flex h-full flex-col items-center justify-end"
              title={`${m.libelle} : ${texte}`}
            >
              {n === 0 ? (
                <div className="bg-border h-1 w-full rounded-t-lg" aria-hidden="true" />
              ) : (
                <div
                  className={`w-full rounded-t-lg ${n < 0 ? "border-terracotta-deep border-2 border-dashed" : couleur}`}
                  style={{ height: `${hauteur}%` }}
                  aria-hidden="true"
                />
              )}
              <span className="text-[12px]">{m.libelle}</span>
              <span className="sr-only">{`${m.libelle} : ${texte}`}</span>
            </li>
          );
        })}
      </ol>
      {/* Mois négatif : écrit sous les barres, sur toute la largeur (illisible dans une colonne). */}
      {valeur === "verseCents" && mois.some((m) => m.verseCents < 0) ? (
        <ul className="mt-2 text-[14px] font-semibold" aria-hidden="true">
          {mois
            .filter((m) => m.verseCents < 0)
            .map((m) => (
              <li key={m.cle}>{`${m.libelle} : ${texteDuMois(m, valeur)}`}</li>
            ))}
        </ul>
      ) : null}

      <table className="sr-only">
        <caption>{TITRE[valeur]}</caption>
        <thead>
          <tr>
            <th scope="col">Mois</th>
            <th scope="col">{COLONNE[valeur]}</th>
          </tr>
        </thead>
        <tbody>
          {mois.map((m) => (
            <tr key={m.cle}>
              <th scope="row">{m.libelle}</th>
              <td>{texteDuMois(m, valeur)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
