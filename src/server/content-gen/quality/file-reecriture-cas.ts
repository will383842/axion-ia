/**
 * File de réécriture des « démarches concrètes » (ContentType `case_study_local`) refusées par
 * le contrôle `analyserArticleCas`. ÉTEINTE PAR DÉFAUT : seule la valeur exacte « true » de
 * `CAS_REECRITURE_ACTIVE` l'allume (Will l'allumera plus tard).
 *
 * Règles : UNE réécriture par jour, plafond de coût journalier réglable
 * (`CAS_REECRITURE_PLAFOND_USD`, 3 $ par défaut), au plus 3 essais par article. Le texte réécrit
 * n'est écrit que s'il passe le contrôle ; sinon l'article reste tel quel (noindex, relecture
 * humaine) et rien n'est écrasé. Dès qu'un texte réécrit passe le contrôle, l'article redevient
 * indexable tout seul : le noindex est un calcul au rendu, pas une donnée.
 *
 * Module PUR : toutes les dépendances sont injectées (aucune base, aucun réseau, aucun Claude).
 */

import { analyserArticleCas, TYPE_CAS } from "./controle-cas";

export type EnvFileCas = Readonly<Record<string, string | undefined>>;

export const MAX_ESSAIS_PAR_CAS = 3;
export const PLAFOND_JOUR_DEFAUT_USD = 3;
export const REECRITURES_MAX_PAR_JOUR = 1;

export function reecritureCasActive(env: EnvFileCas = process.env): boolean {
  return env["CAS_REECRITURE_ACTIVE"] === "true";
}

export function plafondJourUsd(env: EnvFileCas = process.env): number {
  const v = Number(env["CAS_REECRITURE_PLAFOND_USD"]);
  return Number.isFinite(v) && v > 0 ? v : PLAFOND_JOUR_DEFAUT_USD;
}

export interface CasPublie {
  readonly id: string;
  readonly slug: string;
  readonly titre: string;
  readonly html: string;
  /** Nombre d'essais de réécriture déjà faits sur cet article. */
  readonly essais: number;
}

/** Cas qui ne passent pas le contrôle et ont encore des essais, dans l'ordre reçu (le plus ancien d'abord). */
export function casARecrire(candidats: ReadonlyArray<CasPublie>): CasPublie[] {
  return candidats.filter(
    (c) =>
      c.essais < MAX_ESSAIS_PAR_CAS && analyserArticleCas(c.html, TYPE_CAS).problemes.length > 0,
  );
}

export interface DependancesFileCas {
  readonly env?: EnvFileCas;
  /**
   * Réserve ATOMIQUEMENT une réécriture du jour (INCR) et rend le compteur après réservation.
   * Deux lancements simultanés reçoivent deux valeurs différentes : seul le premier (1) passe.
   */
  readonly reserverQuota: () => Promise<number>;
  /** Coût déjà dépensé aujourd'hui par cette file, en dollars. */
  readonly coutAujourdhuiUsd: () => Promise<number>;
  /** Études de cas publiées, du plus ancien au plus récent. */
  readonly candidats: () => Promise<ReadonlyArray<CasPublie>>;
  /** Compte l'essai et le coût (appelée toujours après la tentative, réussie ou non : `finally`). */
  readonly noter: (a: { readonly articleId: string; readonly coutUsd: number }) => Promise<void>;
  /** Réécrit le texte en démarche concrète. `problemes` = ce que le contrôle reproche. */
  readonly reecrire: (a: {
    readonly cas: CasPublie;
    readonly problemes: ReadonlyArray<string>;
  }) => Promise<{ readonly html: string; readonly coutUsd: number }>;
  /** Écrit le texte validé. Peut refuser (porte qualité, verrou) en rendant `false`. */
  readonly enregistrer: (a: { readonly cas: CasPublie; readonly html: string }) => Promise<boolean>;
  /**
   * Garde le texte refusé (avant, après, raison) pour la liste « Refusés à valider ». Facultative ;
   * un échec ici ne change jamais le résultat de la file.
   */
  readonly consignerRefus?: (a: {
    readonly cas: CasPublie;
    readonly html: string;
    readonly raison: string;
  }) => Promise<void>;
}

/** `enregistrer` ne dit pas pourquoi : porte qualité, conformité, faits ou verrou. */
export const RAISON_CAS_NON_ENREGISTRE =
  "Refusé à l'écriture : porte qualité, conformité, vérification des faits ou verrou";

export type StatutFileCas =
  | "desactive"
  | "quota"
  | "plafond"
  | "erreur-reecriture"
  | "rien-a-faire"
  | "reecrit"
  | "refuse-par-controle"
  | "non-enregistre";

export interface ResultatFileCas {
  readonly statut: StatutFileCas;
  readonly slug?: string;
  readonly problemes?: ReadonlyArray<string>;
  readonly coutUsd: number;
}

async function consigner(
  d: DependancesFileCas,
  cas: CasPublie,
  html: string,
  raison: string,
): Promise<void> {
  try {
    await d.consignerRefus?.({ cas, html, raison });
  } catch {
    // La liste est une aide à la relecture : sa panne ne doit pas faire échouer la file.
  }
}

export async function executerFileReecritureCas(d: DependancesFileCas): Promise<ResultatFileCas> {
  const env = d.env ?? process.env;
  if (!reecritureCasActive(env)) return { statut: "desactive", coutUsd: 0 };
  if ((await d.coutAujourdhuiUsd()) >= plafondJourUsd(env)) {
    return { statut: "plafond", coutUsd: 0 };
  }
  const cas = casARecrire(await d.candidats())[0];
  if (!cas) return { statut: "rien-a-faire", coutUsd: 0 };

  // Quota réservé AVANT l'appel payant : deux lancements en même temps ne paient pas deux fois.
  if ((await d.reserverQuota()) > REECRITURES_MAX_PAR_JOUR) {
    return { statut: "quota", coutUsd: 0 };
  }

  const problemes = analyserArticleCas(cas.html, TYPE_CAS).problemes;
  let r: { readonly html: string; readonly coutUsd: number };
  let cout = 0;
  try {
    r = await d.reecrire({ cas, problemes });
    cout = r.coutUsd;
  } catch {
    // L'essai est compté (finally) ; le coût d'un appel en échec est inconnu, il est noté à 0.
    return { statut: "erreur-reecriture", slug: cas.slug, coutUsd: 0 };
  } finally {
    await d.noter({ articleId: cas.id, coutUsd: cout });
  }

  const apres = analyserArticleCas(r.html, TYPE_CAS).problemes;
  if (apres.length > 0) {
    await consigner(d, cas, r.html, `Contrôle des démarches concrètes : ${apres.join(" ; ")}`);
    return { statut: "refuse-par-controle", slug: cas.slug, problemes: apres, coutUsd: r.coutUsd };
  }
  const ecrit = await d.enregistrer({ cas, html: r.html });
  if (!ecrit) await consigner(d, cas, r.html, RAISON_CAS_NON_ENREGISTRE);
  return { statut: ecrit ? "reecrit" : "non-enregistre", slug: cas.slug, coutUsd: r.coutUsd };
}
