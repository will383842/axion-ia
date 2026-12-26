// « Vos Journées IA comptées » (lot 5-E6) : un RELEVÉ, jamais une jauge. Le nombre affiché est celui des lignes.
// Serveur, zéro JavaScript client (`details` natif au-delà de cinq lignes).
import { jourEnLettres, periodeEnLettres } from "@/features/apporteurs-reseau/challenge-regles";

import { premierDuMois, TEXTES_CHALLENGE_V10 as T } from "../textes-v10/challenge";
import type { JourneeComptee } from "./avancement";

const VISIBLES = 5;

function Ligne({ j }: { j: JourneeComptee }) {
  return (
    <li className="border-border flex flex-wrap justify-between gap-x-4 border-t py-2 text-[18px]">
      <span className="text-fg font-bold">{j.client}</span>
      <span className="text-fg-soft">{premierDuMois(jourEnLettres(j.jour, true))}</span>
    </li>
  );
}

export function RelevePersonnel({
  journees,
  debutLe,
  finLe,
}: {
  journees: readonly JourneeComptee[];
  debutLe: string;
  finLe: string;
}) {
  if (journees.length === 0)
    return <p className="text-fg-soft mt-4 text-[18px]">{T.journeesAucune}</p>;
  const reste = journees.slice(VISIBLES);
  return (
    <div className="mt-4" data-releve="">
      <h4 className="text-fg text-[18px] font-bold">
        {T.journeesTitre(periodeEnLettres(debutLe, finLe), journees.length)}
      </h4>
      <ul className="mt-2">
        {journees.slice(0, VISIBLES).map((j, i) => (
          <Ligne key={i} j={j} />
        ))}
      </ul>
      {reste.length > 0 ? (
        <details>
          <summary className="text-terracotta-deep min-h-[48px] cursor-pointer py-3 text-[18px] font-bold">
            {T.toutesLesJournees}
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
