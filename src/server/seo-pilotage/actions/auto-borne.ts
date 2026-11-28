/**
 * Mode automatique borné (P16). ÉTEINT par défaut : `pilotage_seo.mode` vaut `observation` et
 * `pilotage_seo.auto_champs` est vide — aucune écriture automatique n'est alors possible.
 *
 * Quand le mode vaut `auto_borne`, une proposition (ligne `SeoModification` à l'état `proposee`)
 * dont le champ figure dans `auto_champs` est appliquée SANS validation humaine, par le MÊME chemin
 * que P14 (`appliquerProposition` : journal P13, hash, verrou des 28 jours, retour arrière possible).
 * Conditions, toutes revérifiées AVANT chaque écriture :
 *
 * 1. le kill switch (`CONTENT_PILOTAGE_SEO` = "true" exact, ET l'arrêt d'urgence) est relu ;
 * 2. le mode est relu : `auto_borne` seulement (un retour à `observation` fige tout) ;
 * 3. le champ est dans `auto_champs` (défaut []) — sinon la proposition RESTE dans la file de
 *    validation humaine (comportement de P14 inchangé) ;
 * 4. le champ compte au moins SEUIL_VALIDATIONS_AUTO propositions validées par un humain et
 *    jamais annulées (compteur calculé depuis le journal existant : état `appliquee`/`mesuree`,
 *    `decidePar` humain — une annulation fait passer l'état à `annulee`, elle sort du compteur) ;
 * 5. le quota `pilotage_modifs_max_jour` (défaut 3) n'est pas atteint — il compte TOUTES les
 *    écritures automatiques du jour (marque `decidePar = "auto_borne"`), tous champs confondus.
 *
 * On commence par `metaDescription` des articles (PLAN § 11). Aucune cible hors `article`.
 */
import { appliquerProposition, type MotifApplication, type ResultatApplication } from "./appliquer";
import { modeDepuisValeur, pilotageSeoActif } from "../interrupteur";

export const SEUIL_VALIDATIONS_AUTO = 20;
export const QUOTA_MODIFS_MAX_JOUR_DEFAUT = 3;
export const CLE_QUOTA_MODIFS = "pilotage_modifs_max_jour";
/**
 * Marque posée sur `decidePar` d'une écriture automatique : aucun identifiant d'administrateur,
 * et un repère exact pour le quota du jour et pour le compteur de validations HUMAINES.
 */
export const DECIDE_PAR_AUTO = "auto_borne";

/** `auto_champs` de la valeur brute de la clé `pilotage_seo`. Défaut : [] (tout reste humain). */
export function autoChampsDepuisValeur(valeur: unknown): ReadonlyArray<string> {
  if (typeof valeur !== "object" || valeur === null || Array.isArray(valeur)) return [];
  const brut = (valeur as Record<string, unknown>)["auto_champs"];
  if (!Array.isArray(brut)) return [];
  return brut.filter((c): c is string => typeof c === "string" && c.length > 0);
}

/** Quota d'écritures automatiques par jour. Défaut 3 ; une valeur invalide retombe sur le défaut. */
export function quotaModifsDepuisValeur(valeur: unknown): number {
  return typeof valeur === "number" && Number.isFinite(valeur) && valeur >= 0
    ? Math.floor(valeur)
    : QUOTA_MODIFS_MAX_JOUR_DEFAUT;
}

/** Début du jour UTC (même convention que le quota `equipe_maj_max_jour`). */
export function debutJourneeUtc(maintenant: Date): Date {
  const d = new Date(maintenant.getTime());
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

/** Lecteur minimal du journal (compteurs seulement). */
export interface LecteurAutoBorne {
  seoModification: {
    count(a: unknown): Promise<number>;
  };
}

/**
 * Propositions validées PAR UN HUMAIN sur ce champ, jamais annulées (une annulation passe l'état
 * à `annulee`, qui sort du compteur). Les écritures automatiques (`decidePar = auto_borne`) ne
 * comptent pas : elles ne peuvent pas amorcer leur propre condition.
 */
export function compterValidationsHumaines(
  prisma: LecteurAutoBorne,
  champ: string,
): Promise<number> {
  return prisma.seoModification.count({
    where: {
      cibleType: "article",
      champ,
      etat: { in: ["appliquee", "mesuree"] },
      decidePar: { not: null, notIn: [DECIDE_PAR_AUTO] },
    },
  });
}

/** Écritures automatiques du jour (tous champs confondus), pour le quota. */
export function compterEcrituresAutoDuJour(
  prisma: LecteurAutoBorne,
  maintenant: Date,
): Promise<number> {
  return prisma.seoModification.count({
    where: { decidePar: DECIDE_PAR_AUTO, appliqueeLe: { gte: debutJourneeUtc(maintenant) } },
  });
}

export interface PropositionCandidate {
  readonly id: string;
  readonly champ: string;
  readonly cibleType: string;
}

export type MotifRestant =
  | "mode_non_auto"
  | "arret_urgence"
  | "champ_hors_liste"
  | "validations_insuffisantes"
  | "quota_atteint"
  | MotifApplication;

export interface BilanAutoBorne {
  readonly appliquees: number;
  /** Propositions laissées dans la file de validation humaine, avec le motif. */
  readonly restees: ReadonlyArray<{ readonly id: string; readonly motif: MotifRestant }>;
  readonly arret?: "eteint";
}

export interface DependancesAutoBorne {
  readonly prisma: LecteurAutoBorne;
  /** Propositions ouvertes (état `proposee`), listées par l'appelant. */
  readonly listerProposees: () => Promise<ReadonlyArray<PropositionCandidate>>;
  /** Relit la valeur BRUTE de la clé `pilotage_seo` (mode + auto_champs) AVANT chaque écriture. */
  readonly lireConfigPilotage: () => Promise<unknown>;
  /** Relit la valeur brute de `pilotage_modifs_max_jour` AVANT chaque écriture. */
  readonly lireQuota: () => Promise<unknown>;
  /** Relit l'arrêt d'urgence AVANT chaque écriture (fail-safe : un doute vaut « actif »). */
  readonly killSwitchActif: () => Promise<boolean>;
  /**
   * Chemin d'application de P14, branché par l'appelant sur `appliquerProposition` dans sa
   * transaction (mêmes gardes : hash, slug, verrou, journal). Appelé avec `decidePar` = auto.
   */
  readonly appliquer: (modificationId: string) => Promise<ResultatApplication>;
  readonly maintenant: Date;
  readonly env?: Readonly<Record<string, string | undefined>>;
}

/**
 * Traite la file des propositions en mode automatique borné. Chaque condition est RELUE juste
 * avant l'écriture de chaque proposition : un kill switch ou un mode changé entre la décision et
 * l'écriture arrête net (la proposition reste dans la file, rien n'est écrit).
 */
export async function traiterPropositionsAutoBornees(
  d: DependancesAutoBorne,
): Promise<BilanAutoBorne> {
  if (!pilotageSeoActif(d.env)) return { appliquees: 0, restees: [], arret: "eteint" };

  let appliquees = 0;
  const restees: { id: string; motif: MotifRestant }[] = [];
  for (const p of await d.listerProposees()) {
    const reste = (motif: MotifRestant) => restees.push({ id: p.id, motif });
    // 1 et 2 : interrupteur et mode, relus AVANT l'écriture de CETTE proposition.
    if (!pilotageSeoActif(d.env) || (await d.killSwitchActif())) {
      reste("arret_urgence");
      continue;
    }
    const config = await d.lireConfigPilotage();
    if (modeDepuisValeur(config) !== "auto_borne") {
      reste("mode_non_auto");
      continue;
    }
    // 3 : liste blanche du mode, et jamais hors articles en V1.
    if (p.cibleType !== "article" || !autoChampsDepuisValeur(config).includes(p.champ)) {
      reste("champ_hors_liste");
      continue;
    }
    // 4 : 20 validations humaines sans retour arrière sur ce champ.
    if ((await compterValidationsHumaines(d.prisma, p.champ)) < SEUIL_VALIDATIONS_AUTO) {
      reste("validations_insuffisantes");
      continue;
    }
    // 5 : quota du jour, toutes écritures automatiques comprises.
    const quota = quotaModifsDepuisValeur(await d.lireQuota());
    if ((await compterEcrituresAutoDuJour(d.prisma, d.maintenant)) >= quota) {
      reste("quota_atteint");
      continue;
    }
    const r = await d.appliquer(p.id);
    if (r.ok) appliquees += 1;
    else reste(r.motif);
  }
  return { appliquees, restees };
}

/** Ré-export du chemin d'application, pour que l'appelant n'importe qu'un seul module. */
export { appliquerProposition };
