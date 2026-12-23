import type { EtatDeclaration } from "@/features/apporteurs-reseau/declaration-regles";

import { lienOnglet, type ContexteEspace } from "../../_vues/contexte";
import { TuilesResume } from "../blocs/TuilesResume";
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

/** Trois tuiles chiffrées, liens GET `?etat=` qui filtrent la liste côté serveur. Serveur. */
export function BandeResume({
  contexte,
  nombres,
}: {
  contexte: ContexteEspace;
  nombres: Record<FiltreEntreprises, number>;
}) {
  const lien = (e: FiltreEntreprises) => lienOnglet(contexte, `/entreprises?etat=${e}`);
  return (
    <div role="group" aria-label={T.etiquetteResume}>
      <TuilesResume
        tuiles={[
          {
            href: lien("suivre"),
            icone: "horloge",
            nombre: nombres.suivre,
            libelle: T.tuileSuivre,
          },
          {
            href: lien("protegees"),
            icone: "cadenas",
            nombre: nombres.protegees,
            libelle: T.tuileProtegees,
          },
          {
            href: lien("terminees"),
            icone: "coche",
            nombre: nombres.terminees,
            libelle: T.tuileTerminees,
          },
        ]}
      />
    </div>
  );
}
