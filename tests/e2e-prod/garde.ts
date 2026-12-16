// GARDE DES ESSAIS EN PRODUCTION (pages collaborateurs, 10/12/2026).
//
// - Refuse de se charger sans BASE_URL, ou dans la CI.
// - Cible par défaut autorisée : https://axion-ia.com (ou www). Toute autre cible https exige
//   E2E_PROD_HOTE_LIBRE=1 (préproduction) ; http n'est jamais accepté.
// - LECTURE SEULE par défaut. Une écriture (formulaire envoyé, case cochée, page retirée) exige
//   E2E_PROD_ECRITURE=1 ET ne vise que les dossiers d'essai déclarés par variables
//   ESSAI_<N>_* (voir `dossiers-essai.ts`). Aucune adresse de vraie personne n'est jamais lue ni saisie.

/** Variables lues (process.env ou un objet de test). */
export type Env = Readonly<Record<string, string | undefined>>;

export function verifierCible(env: Env = process.env): string {
  if (env["CI"] === "true" || env["GITHUB_ACTIONS"] === "true") {
    throw new Error("Essais en production refusés dans la CI : à lancer à la main par le pilote.");
  }
  const brut = env["BASE_URL"];
  if (!brut) {
    throw new Error("BASE_URL est obligatoire (ex. BASE_URL=https://axion-ia.com).");
  }
  let url: URL;
  try {
    url = new URL(brut);
  } catch {
    throw new Error("BASE_URL illisible.");
  }
  if (url.protocol !== "https:") throw new Error("BASE_URL doit être en https.");
  const hotesProd = ["axion-ia.com", "www.axion-ia.com"];
  if (!hotesProd.includes(url.hostname) && env["E2E_PROD_HOTE_LIBRE"] !== "1") {
    throw new Error(
      "BASE_URL hors axion-ia.com : poser E2E_PROD_HOTE_LIBRE=1 si c'est voulu (préproduction).",
    );
  }
  return url.origin;
}

/** Vrai seulement si le pilote a explicitement autorisé les écritures sur les dossiers d'essai. */
export function ecritureAutorisee(env: Env = process.env): boolean {
  return env["E2E_PROD_ECRITURE"] === "1";
}

/** Adresse d'essai : forme <persona>+essai@domaine, rien d'autre (aucune vraie personne). */
export const MOTIF_ADRESSE_ESSAI = /^[^@\s]+\+essai@[^@\s]+\.[a-z]{2,}$/i;
