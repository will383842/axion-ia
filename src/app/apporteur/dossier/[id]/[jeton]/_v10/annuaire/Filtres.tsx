// « Quel métier ? » et « Quelle taille ? » : boutons radio ordinaires, sans JavaScript, toutes les
// pastilles visibles. Montés seulement si `CANAL_SAIT_FILTRER` (voir `filtres-canal.ts`).

import { TEXTES_TROUVER as T } from "./textes";

const PASTILLE =
  "border-border-strong bg-paper text-fg has-checked:text-ink has-checked:border-transparent has-checked:bg-[var(--color-pep-safran)] has-focus-visible:outline-terracotta inline-flex min-h-[48px] cursor-pointer items-center rounded-full border-2 px-4 text-[18px] font-bold has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-solid";

function Groupe({
  nom,
  question,
  choix,
}: {
  nom: string;
  question: string;
  choix: readonly (readonly [string, string])[];
}) {
  return (
    <fieldset>
      <legend className="font-bold">{question}</legend>
      <div className="mt-1 flex flex-wrap gap-2">
        {choix.map(([valeur, libelle]) => (
          <label key={valeur} className={PASTILLE}>
            <input
              type="radio"
              name={nom}
              value={valeur}
              defaultChecked={valeur === ""}
              className="sr-only"
            />
            {libelle}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function FiltresTrouver() {
  return (
    <div className="space-y-4">
      <Groupe nom="metier" question={T.metier} choix={T.metiers} />
      <Groupe nom="taille" question={T.taille} choix={T.tailles} />
    </div>
  );
}
