/**
 * Plafonds de dépense de l'équipe SEO, pour l'AFFICHAGE de la console seulement.
 * Dépôt public : AUCUN montant n'est écrit ici. Les valeurs viennent de variables d'environnement
 * lues côté serveur (déclarées optionnelles dans `src/env.ts`, sans valeur par défaut) :
 * SEO_EQUIPE_PLAFOND_PASSAGE_USD, SEO_EQUIPE_PLAFOND_JOUR_USD, SEO_EQUIPE_PLAFOND_SEMAINE_USD,
 * SEO_EQUIPE_PLAFOND_MENSUEL_USD.
 * Absente, vide, nulle ou invalide : le plafond vaut `null` (« plafond non renseigné ») et rien
 * n'en est déduit : ni pourcentage, ni dépassement.
 */
export interface PlafondsEquipeUsd {
  readonly passage: number | null;
  readonly jour: number | null;
  readonly semaine: number | null;
  readonly mensuel: number | null;
}

export type EnvPlafondsEquipe = Readonly<Record<string, string | undefined>>;

/** Nombre décimal strictement positif, sinon `null`. */
function lire(brut: string | undefined): number | null {
  const v = brut?.trim();
  if (v === undefined || !/^[0-9]+(\.[0-9]+)?$/.test(v)) return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function lirePlafondsEquipe(env: EnvPlafondsEquipe = process.env): PlafondsEquipeUsd {
  return {
    passage: lire(env.SEO_EQUIPE_PLAFOND_PASSAGE_USD),
    jour: lire(env.SEO_EQUIPE_PLAFOND_JOUR_USD),
    semaine: lire(env.SEO_EQUIPE_PLAFOND_SEMAINE_USD),
    mensuel: lire(env.SEO_EQUIPE_PLAFOND_MENSUEL_USD),
  };
}
