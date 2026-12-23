/**
 * File de réécriture des « démarches concrètes » (ContentType `case_study_local`) refusées par
 * le contrôle `analyserArticleCas`. ÉTEINTE PAR DÉFAUT : seule la valeur exacte « true » de
 * `CAS_REECRITURE_ACTIVE` l'allume (Will l'allumera plus tard).
 *
 * Règles : `CAS_REECRITURES_PAR_JOUR` réécritures par jour (1 à 100, défaut 1), plafond de coût
 * journalier réglable (`CAS_REECRITURE_PLAFOND_USD`, 60 $ par défaut), au plus 3 essais par article.
 * La file s'arrête toute seule quand plus aucun article n'est à réécrire. Le texte réécrit
 * n'est écrit que s'il passe le contrôle ET le contrôle doctrine ; sinon l'article reste tel quel (noindex, relecture
 * humaine) et rien n'est écrasé. Dès qu'un texte réécrit passe le contrôle, l'article redevient
 * indexable tout seul : le noindex est un calcul au rendu, pas une donnée.
 *
 * Module PUR : toutes les dépendances sont injectées (aucune base, aucun réseau, aucun Claude).
 */

import { analyserArticleCas, TYPE_CAS } from "./controle-cas";

export type EnvFileCas = Readonly<Record<string, string | undefined>>;

export const MAX_ESSAIS_PAR_CAS = 3;
export const PLAFOND_JOUR_DEFAUT_USD = 60;
export const REECRITURES_PAR_JOUR_DEFAUT = 1;
export const REECRITURES_PAR_JOUR_MAX = 100;

export function reecritureCasActive(env: EnvFileCas = process.env): boolean {
  return env["CAS_REECRITURE_ACTIVE"] === "true";
}

export function plafondJourUsd(env: EnvFileCas = process.env): number {
  const v = Number(env["CAS_REECRITURE_PLAFOND_USD"]);
  return Number.isFinite(v) && v > 0 ? v : PLAFOND_JOUR_DEFAUT_USD;
}

/** Nombre de réécritures par jour : entier de 1 à 100, défaut 1 si absent ou invalide. */
export function reecrituresParJour(env: EnvFileCas = process.env): number {
  const v = Math.floor(Number(env["CAS_REECRITURES_PAR_JOUR"]));
  if (!Number.isFinite(v) || v < 1) return REECRITURES_PAR_JOUR_DEFAUT;
  return Math.min(v, REECRITURES_PAR_JOUR_MAX);
}

export interface CasPublie {
  readonly id: string;
  readonly slug: string;
  readonly titre: string;
  readonly html: string;
  /** Données réelles de l'article publié, pour la porte qualité (mise à jour). */
  readonly datePublication?: Date | null;
  readonly directAnswer?: string | null;
  readonly keyTakeaway?: string | null;
  /** Nombre d'essais de réécriture déjà faits sur cet article. */
  readonly essais: number;
  /** Motif (borné) du refus de l'essai précédent, retransmis dans la consigne de rédaction. */
  readonly motifPrecedent?: string;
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
   * Deux lancements simultanés reçoivent deux valeurs différentes : au-delà du nombre par jour, refus.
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
  /** Contrôle doctrine (`checkDoctrine`) : violations bloquantes, vide si conforme. */
  readonly controlerDoctrine: (html: string) => Promise<ReadonlyArray<string>>;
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

export type StatutCasReecrit =
  | "reecrit"
  | "erreur-reecriture"
  | "refuse-par-controle"
  | "refuse-par-doctrine"
  | "non-enregistre";

export interface ResultatCasReecrit {
  readonly statut: StatutCasReecrit;
  readonly slug: string;
  readonly problemes?: ReadonlyArray<string>;
  readonly coutUsd: number;
}

export type StatutFileCas = "desactive" | "quota" | "plafond" | "rien-a-faire" | "termine";

export interface ResultatFileCas {
  readonly statut: StatutFileCas;
  readonly resultats: ReadonlyArray<ResultatCasReecrit>;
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

async function traiter(d: DependancesFileCas, cas: CasPublie): Promise<ResultatCasReecrit> {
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
  const doctrine = await d.controlerDoctrine(r.html);
  if (doctrine.length > 0) {
    await consigner(d, cas, r.html, `Contrôle doctrine : ${doctrine.join(" ; ")}`);
    return {
      statut: "refuse-par-doctrine",
      slug: cas.slug,
      problemes: doctrine,
      coutUsd: r.coutUsd,
    };
  }
  const ecrit = await d.enregistrer({ cas, html: r.html });
  if (!ecrit) await consigner(d, cas, r.html, RAISON_CAS_NON_ENREGISTRE);
  return { statut: ecrit ? "reecrit" : "non-enregistre", slug: cas.slug, coutUsd: r.coutUsd };
}

export async function executerFileReecritureCas(d: DependancesFileCas): Promise<ResultatFileCas> {
  const env = d.env ?? process.env;
  if (!reecritureCasActive(env)) return { statut: "desactive", resultats: [], coutUsd: 0 };

  const parJour = reecrituresParJour(env);
  const plafond = plafondJourUsd(env);
  const resultats: ResultatCasReecrit[] = [];
  let total = 0;
  let statut: StatutFileCas = "rien-a-faire";
  const vus = new Set<string>();
  // Lu UNE fois : `noter` écrit déjà le coût de chaque article dans le compteur du jour,
  // donc relire ce compteur à chaque tour et y ajouter `total` compterait le coût deux fois.
  const coutAvantPassage = await d.coutAujourdhuiUsd();

  for (let i = 0; i < parJour; i++) {
    if (coutAvantPassage + total >= plafond) {
      statut = resultats.length > 0 ? "termine" : "plafond";
      break;
    }
    // Liste relue à chaque tour ; liste vide = la file s'arrête toute seule, sans appel payant.
    const cas = casARecrire(await d.candidats()).find((c) => !vus.has(c.id));
    if (!cas) {
      statut = resultats.length > 0 ? "termine" : "rien-a-faire";
      break;
    }
    // Quota réservé AVANT l'appel payant : deux lancements en même temps ne paient pas deux fois.
    if ((await d.reserverQuota()) > parJour) {
      statut = resultats.length > 0 ? "termine" : "quota";
      break;
    }
    vus.add(cas.id);
    const res = await traiter(d, cas);
    resultats.push(res);
    total += res.coutUsd;
    statut = "termine";
  }
  return { statut, resultats, coutUsd: total };
}
