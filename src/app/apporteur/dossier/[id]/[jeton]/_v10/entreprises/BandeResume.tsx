import type { EtatDeclaration } from "@/features/apporteurs-reseau/declaration-regles";

import { lienOnglet, type ContexteEspace } from "../../_vues/contexte";
import { Icone, type NomIcone } from "../icones";
import { TEXTES_ENTREPRISES as T } from "../textes-v10/entreprises";

export type FiltreEntreprises = "suivre" | "protegees" | "terminees";

const GROUPE_DE: Partial<Record<EtatDeclaration, FiltreEntreprises>> = {
  a_l_etude: "suivre",
  sans_reponse: "suivre",
  en_attente: "suivre",
  reservee: "protegees",
  confirmee: "protegees",
  expiree: "terminees",
  // PR 3435 : « Terminée le … » et « Validée, à vous jusqu'au … » ne disparaissent d'aucun groupe.
  terminee: "terminees",
  validee: "protegees",
  // « non_disponible » n'a pas de tuile : il reste dans la liste complète, jamais dans un filtre.
};

/** Le filtre demandé (`?etat=`), ou `null` : une valeur inconnue ne filtre rien. */
export function filtreDepuis(brut: string | undefined): FiltreEntreprises | null {
  return brut === "suivre" || brut === "protegees" || brut === "terminees" ? brut : null;
}

/**
 * Le regroupement des déclarations de l'apporteur en trois groupes, par état. Une SEULE lecture
 * alimente les tuiles et la liste : les nombres des tuiles sont la longueur de ces groupes.
 */
export function grouperDeclarations<T extends { etat: EtatDeclaration }>(
  declarations: ReadonlyArray<T>,
): Record<FiltreEntreprises, T[]> {
  const g: Record<FiltreEntreprises, T[]> = { suivre: [], protegees: [], terminees: [] };
  for (const d of declarations) {
    const groupe = GROUPE_DE[d.etat];
    if (groupe) g[groupe].push(d);
  }
  return g;
}

/** Trois tuiles chiffrées, liens GET `?etat=` qui filtrent la liste côté serveur ; la choisie passe sur encre. */
export function BandeResume({
  contexte,
  nombres,
  choisi = null,
}: {
  contexte: ContexteEspace;
  nombres: Record<FiltreEntreprises, number>;
  choisi?: FiltreEntreprises | null;
}) {
  const tuiles: Array<{ cle: FiltreEntreprises; icone: NomIcone; libelle: string; fond: string }> =
    [
      { cle: "suivre", icone: "horloge", libelle: T.tuileSuivre, fond: "pechevif" },
      { cle: "protegees", icone: "cadenas", libelle: T.tuileProtegees, fond: "vertdoux" },
      { cle: "terminees", icone: "coche", libelle: T.tuileTerminees, fond: "sable" },
    ];
  return (
    <div role="group" aria-label={T.etiquetteResume}>
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9.5rem),1fr))] gap-2">
        {tuiles.map((t) => (
          <li key={t.cle} className="min-w-0">
            <a
              href={lienOnglet(contexte, `/entreprises?etat=${t.cle}`)}
              data-fond={choisi === t.cle ? "encre" : t.fond}
              {...(choisi === t.cle ? { "aria-current": "true" as const } : {})}
              className="focus-visible:outline-mocha flex h-full min-h-[48px] flex-col gap-1 rounded-2xl p-3 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-solid"
            >
              <span className="flex items-center justify-between gap-2">
                <span className="text-[28px] leading-none font-extrabold">{nombres[t.cle]}</span>
                <Icone nom={t.icone} taille={22} />
              </span>
              <span className="text-[18px] leading-tight font-bold">{t.libelle}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
