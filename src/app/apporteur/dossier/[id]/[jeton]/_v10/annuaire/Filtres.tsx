// « Quel métier ? » et « Quelle taille ? » : boutons radio ordinaires, sans JavaScript, toutes les
// pastilles visibles. Les valeurs sont celles des calculs (`filtres/`), montées sous
// `FILTRES_DISPONIBLES`.

import { FAMILLES_METIERS } from "@/features/apporteurs-reseau/annuaire/filtres/metiers";
import { TAILLES } from "@/features/apporteurs-reseau/annuaire/filtres/tailles";

import { TEXTES_TROUVER as T } from "./textes";

const PASTILLE =
  "border-border-strong bg-paper text-fg has-checked:text-ink has-checked:border-transparent has-checked:bg-[var(--color-pep-safran)] has-focus-visible:outline-terracotta inline-flex min-h-[48px] cursor-pointer items-center rounded-full border-2 px-4 text-[18px] font-bold has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-solid";

function Groupe({
  nom,
  question,
  tous,
  libelles,
  choisi,
}: {
  nom: string;
  question: string;
  /** Le libellé du choix vide : rien n'est filtré. */
  tous: string;
  libelles: Readonly<Record<string, string>>;
  choisi: string;
}) {
  const coche = Object.hasOwn(libelles, choisi) ? choisi : "";
  return (
    <fieldset>
      <legend className="font-bold">{question}</legend>
      <div className="mt-1 flex flex-wrap gap-2">
        {[["", tous] as const, ...Object.entries(libelles)].map(([valeur, libelle]) => (
          <label key={valeur} className={PASTILLE}>
            <input
              type="radio"
              name={nom}
              value={valeur}
              defaultChecked={valeur === coche}
              className="sr-only"
            />
            {libelle}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Les libellés dans l'ordre des listes de calcul : une valeur sans libellé ne compile pas. */
const enOrdre = <C extends string>(valeurs: object, libelles: Readonly<Record<C, string>>) =>
  Object.fromEntries((Object.keys(valeurs) as C[]).map((v) => [v, libelles[v]]));

export function FiltresTrouver({ metier, taille }: { metier: string; taille: string }) {
  return (
    <div className="space-y-4">
      <Groupe
        nom="metier"
        question={T.metier}
        tous={T.tousMetiers}
        libelles={enOrdre(FAMILLES_METIERS, T.metiers)}
        choisi={metier}
      />
      <Groupe
        nom="taille"
        question={T.taille}
        tous={T.toutesTailles}
        libelles={enOrdre(TAILLES, T.tailles)}
        choisi={taille}
      />
    </div>
  );
}
