// « Vos Journées IA comptées » (lot 5-E6) : un RELEVÉ, jamais une jauge. Le nombre est celui du serveur, et
// non celui des lignes (une ligne = une facture). Relevé vide : rien. Une formation n'est jamais appelée
// « Journée IA ». Serveur, zéro JavaScript client (`details` natif au-delà de cinq lignes).
import type { LigneJourneeComptee } from "@/features/apporteurs-reseau/challenge-avancement";
import { jourEnLettres, periodeEnLettres } from "@/features/apporteurs-reseau/challenge-regles";

import { premierDuMois, TEXTES_CHALLENGE_V10 as T } from "../textes-v10/challenge";

const VISIBLES = 5;

function Ligne({ j }: { j: LigneJourneeComptee }) {
  const unites =
    j.produit === "formation"
      ? T.formation(j.journees)
      : j.journees > 1
        ? T.journeesDeLaLigne(j.journees)
        : null;
  return (
    <li className="border-border flex flex-wrap justify-between gap-x-4 border-t py-2 text-[18px]">
      <span className="text-fg font-bold">{j.clientNom.trim() || T.client}</span>
      <span className="text-fg-soft">
        {premierDuMois(jourEnLettres(j.jourFacture, true))}
        {unites ? ` · ${unites}` : null}
      </span>
    </li>
  );
}

export function RelevePersonnel({
  lignes,
  nombre,
  debutLe,
  finLe,
}: {
  lignes: readonly LigneJourneeComptee[];
  nombre: number;
  debutLe: string;
  finLe: string;
}) {
  if (lignes.length === 0) return null;
  const formations = lignes.filter((l) => l.produit === "formation").length;
  const genre =
    formations === 0 ? "journees" : formations === lignes.length ? "formations" : "ventes";
  const reste = lignes.slice(VISIBLES);
  return (
    <div className="mt-4" data-releve="">
      <h4 className="text-fg text-[18px] font-bold">
        {T.releveTitre(genre, periodeEnLettres(debutLe, finLe), nombre)}
      </h4>
      <ul className="mt-2">
        {lignes.slice(0, VISIBLES).map((j, i) => (
          <Ligne key={i} j={j} />
        ))}
      </ul>
      {reste.length > 0 ? (
        <details>
          <summary className="text-terracotta-deep focus-visible:outline-terracotta min-h-[48px] cursor-pointer py-3 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid">
            {T.toutesLesLignes}
          </summary>
          <ul>
            {reste.map((j, i) => (
              <Ligne key={i} j={j} />
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
