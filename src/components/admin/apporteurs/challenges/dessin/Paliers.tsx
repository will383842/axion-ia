/**
 * Les niveaux d'un challenge en escalier : le montant au-dessus, le nombre de Journées dessous.
 * Tout vient de la base ; aucune personne n'est placée dessus (le code ne le calcule pas).
 */
import { montantEnLettres } from "@/features/apporteurs-reseau/challenge-regles";

export interface NiveauDessin {
  seuil: number;
  montantHtCents: number;
}

// La teinte du milieu est celle de la maquette jugée (charte), sans jeton dans la peau.
const TEINTES = ["var(--cd-ambre-doux)", "#f2c766", "var(--cd-ambre)"] as const; // hex-ok:

export function Paliers({
  niveaux,
  grand,
}: {
  niveaux: readonly NiveauDessin[];
  grand?: boolean;
}): React.ReactElement {
  const hauteur = grand ? 120 : 68;
  const nb = niveaux.length;
  return (
    <ul
      aria-label="Niveaux : Journées IA et prime HT"
      className="flex w-full items-end gap-[6px]"
      data-paliers={nb}
    >
      {niveaux.map((n, i) => (
        <li key={`${n.seuil}-${i}`} className="flex flex-1 flex-col text-center">
          <span
            className={
              grand
                ? "text-[17px] leading-tight font-bold [overflow-wrap:anywhere]"
                : "text-[14px] leading-tight font-semibold [overflow-wrap:anywhere]"
            }
          >
            {montantEnLettres(n.montantHtCents)}
            <span className="sr-only"> HT</span>
          </span>
          <span
            aria-hidden="true"
            className="monte mt-1 block rounded-t-[8px]"
            style={{
              height: (hauteur * (i + 1)) / nb,
              background: TEINTES[nb === 1 ? 2 : Math.min(2, Math.floor((i * 3) / nb))],
            }}
          />
          <span className="block bg-[color:var(--cd-mocha)] py-1 text-[14px] font-bold text-white">
            {n.seuil}
            <span className="sr-only"> Journée(s) IA</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
