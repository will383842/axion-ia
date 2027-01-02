/**
 * Les filtres choisis deviennent les champs du service. Seules des valeurs de listes fermées passent :
 * un code INSEE connu, une famille de métiers, une taille. Rien de ce que la personne a tapé ne part.
 */
import "server-only";

import type { DemandeAnnuaire } from "../format";
import { communeConnue, communesVoisines } from "./communes";
import { FILTRES_DISPONIBLES } from "./disponibles";
import { nafDuMetier } from "./metiers";
import { tranchesDeLaTaille } from "./tailles";

export interface FiltresChoisis {
  /** Code INSEE d'une commune proposée par `proposerCommunes`. */
  ville?: string;
  metier?: string;
  taille?: string;
}

export type DemandeAvecFiltres = DemandeAnnuaire & { filtres?: FiltresChoisis };

const CLES: readonly string[] = ["ville", "metier", "taille"];

/**
 * `null` : filtre hors liste, ou filtres pas encore ouverts. Sans filtre effectif, la demande garde
 * ses seuls champs d'avant. Une ville remplace le département et toute liste de communes.
 */
export function preparerDemande(demande: DemandeAvecFiltres): DemandeAnnuaire | null {
  // `tranchesEffectif` ne vient que d'ici : reçu de l'appelant, il est écarté.
  const {
    filtres,
    tranchesEffectif: _ecarte,
    ...reste
  } = demande as DemandeAvecFiltres & {
    tranchesEffectif?: unknown;
  };
  if (filtres === undefined) return reste;
  if (typeof filtres !== "object" || filtres === null || Array.isArray(filtres)) return null;
  const choisis = Object.entries(filtres).filter(
    ([cle, v]) => v !== undefined && v !== "" && !(cle === "taille" && v === "toutes"),
  );
  if (choisis.length === 0) return reste;
  if (!FILTRES_DISPONIBLES || choisis.some(([cle]) => !CLES.includes(cle))) return null;

  const { ville, metier, taille } = Object.fromEntries(choisis) as Record<string, unknown>;
  const prete: DemandeAnnuaire = { ...reste };
  if (ville !== undefined) {
    if (typeof ville !== "string" || !communeConnue(ville)) return null;
    prete.communesInsee = communesVoisines(ville);
    delete prete.departements;
  }
  if (metier !== undefined) {
    const naf = nafDuMetier(metier);
    if (!naf) return null;
    prete.naf = naf;
  }
  if (taille !== undefined) {
    const tranches = tranchesDeLaTaille(taille);
    if (!tranches) return null;
    prete.tranchesEffectif = tranches;
  }
  return prete;
}
