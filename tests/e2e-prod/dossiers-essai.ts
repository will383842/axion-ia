// DOSSIERS D'ESSAI fournis par le pilote (créés par scripts/e2e-prod/creer-dossiers-essai.ts, marqués ESSAI).
// Variables, pour N = 1 à 9 :
//   ESSAI_<N>_LIEN   lien de l'espace (https://axion-ia.com/apporteur/dossier/<id>/<jeton>), SANS « /ma-page »
//   ESSAI_<N>_SLUG   adresse publique de la page une fois publiée (ex. camille-essai), facultatif
// Une écriture ne vise JAMAIS autre chose que ces liens. Aucun lien de vraie personne ne doit y figurer.
import { test } from "@playwright/test";

import { ecritureAutorisee, MOTIF_ADRESSE_ESSAI, verifierCible } from "./garde";

export interface DossierEssai {
  readonly n: number;
  /** Racine de l'espace, sans barre finale. */
  readonly lien: string;
  readonly maPage: string;
  readonly slug: string | null;
}

const MOTIF_LIEN = /^\/apporteur\/dossier\/[0-9a-f-]{36}\/[A-Za-z0-9_-]{43}$/;

export function dossierEssai(n: number, env: NodeJS.ProcessEnv = process.env): DossierEssai | null {
  const brut = env[`ESSAI_${n}_LIEN`];
  if (!brut) return null;
  const origine = verifierCible(env);
  const url = new URL(brut.replace(/\/+$/, "").replace(/\/ma-page$/, ""));
  if (url.origin !== origine) {
    throw new Error(`ESSAI_${n}_LIEN ne vise pas ${origine}.`);
  }
  if (!MOTIF_LIEN.test(url.pathname)) {
    throw new Error(`ESSAI_${n}_LIEN mal formé (attendu /apporteur/dossier/<uuid>/<jeton>).`);
  }
  const slug = env[`ESSAI_${n}_SLUG`]?.trim() || null;
  if (slug !== null && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error(`ESSAI_${n}_SLUG mal formé.`);
  }
  return { n, lien: url.pathname, maPage: `${url.pathname}/ma-page`, slug };
}

/** Saute le test si le dossier n'est pas fourni. */
export function exigerDossier(n: number): DossierEssai {
  const d = dossierEssai(n);
  test.skip(d === null, `ESSAI_${n}_LIEN non fourni : scénario sauté.`);
  return d as DossierEssai;
}

/** Saute le test si les écritures ne sont pas autorisées (lecture seule par défaut). */
export function exigerEcriture(): void {
  test.skip(
    !ecritureAutorisee(),
    "Lecture seule : poser E2E_PROD_ECRITURE=1 pour écrire sur les dossiers d'essai.",
  );
}

/** Adresse d'essai (jeton <ADRESSE_ESSAI_n> du plan) : refusée si elle ne porte pas « +essai@ ». */
export function adresseEssai(nom: string, env: NodeJS.ProcessEnv = process.env): string | null {
  const v = env[nom]?.trim();
  if (!v) return null;
  if (!MOTIF_ADRESSE_ESSAI.test(v)) {
    throw new Error(`${nom} doit avoir la forme <persona>+essai@domaine (aucune vraie personne).`);
  }
  return v;
}

/** Slugs déclarés publiés / retirés, pour le persona « moteur de recherche ». */
export function listeSlugs(nom: string, env: NodeJS.ProcessEnv = process.env): string[] {
  return (env[nom] ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s));
}
