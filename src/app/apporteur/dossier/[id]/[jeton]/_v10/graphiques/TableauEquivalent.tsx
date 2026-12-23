// « Voir les chiffres en tableau » : les mêmes valeurs que le dessin, pour les lecteurs d'écran
// et pour qui préfère lire. Composant SERVEUR : un <details>, aucun JavaScript.

import { TEXTES_GRAPHIQUES } from "../textes-v10/graphiques";

export type LigneTableau = { libelle: string; texte: string };

export function TableauEquivalent({
  titre,
  colonne,
  lignes,
}: {
  titre: string;
  colonne: string;
  lignes: readonly LigneTableau[];
}): React.JSX.Element {
  return (
    <details className="group mt-3 text-[18px] text-[var(--color-fg)]">
      <summary className="flex min-h-12 cursor-pointer items-center gap-2 font-semibold text-[var(--color-terracotta-deep)] marker:hidden">
        <svg
          viewBox="0 0 24 24"
          className="size-4 transition-transform group-open:rotate-180"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          focusable="false"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
        {TEXTES_GRAPHIQUES.voirTableau}
      </summary>
      <table className="mt-2 w-full border-collapse text-left">
        <caption className="sr-only">{titre}</caption>
        <thead>
          <tr>
            <th scope="col" className="border-b border-[var(--color-border)] py-2 font-semibold">
              {TEXTES_GRAPHIQUES.colonneMois}
            </th>
            <th
              scope="col"
              className="border-b border-[var(--color-border)] py-2 text-right font-semibold"
            >
              {colonne}
            </th>
          </tr>
        </thead>
        <tbody>
          {lignes.map((l, i) => (
            <tr key={`${l.libelle}-${i}`}>
              <th scope="row" className="border-b border-[var(--color-border)] py-2 font-medium">
                {l.libelle}
              </th>
              <td className="border-b border-[var(--color-border)] py-2 text-right">{l.texte}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
