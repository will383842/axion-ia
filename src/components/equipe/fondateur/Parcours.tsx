import { T_CORPS, T_H3, T_PETIT } from "@/components/recrutement/rejoindre/echelle";
import type { ContenuFondateur } from "@/lib/equipe/fondateur/contenu-provisoire";

type Etapes = NonNullable<ContenuFondateur["parcours"]>;

/** Frise datée du parcours : `<ol>` (ordre = ordre fourni), filet doré, rien d'inventé. */
export function Parcours({ etapes }: { etapes: Etapes }) {
  return (
    <div data-bloc="parcours" className="mt-5">
      <h3 className={`mb-2 font-serif ${T_H3} font-semibold`}>Parcours</h3>
      <ol className="border-pep-fondateur-or m-0 list-none border-l-2 p-0 pl-4">
        {etapes.map((e) => (
          <li key={`${e.periode}-${e.fonction}`} className="relative mb-3 last:mb-0">
            <span
              aria-hidden="true"
              className="bg-pep-fondateur-or absolute top-1.5 -left-[23px] size-3 rounded-full"
            />
            <span className={`text-pep-fondateur-or block ${T_PETIT} font-bold`}>{e.periode}</span>
            <span className={`block ${T_CORPS}`}>
              {e.fonction}
              {e.effectifMax ? ` · jusqu’à ${e.effectifMax} personnes` : ""}
              {e.international ? " · international" : ""}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
