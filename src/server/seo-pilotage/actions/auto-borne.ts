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
 * 4. le champ compte au moins SEUIL_VALIDATIONS_AUTO propositions validées par un humain, et
 *    AUCUNE annulation humaine sur ce champ (compteur calculé depuis le journal existant) ;
 * 5. aucune écriture `auto_borne` de ce champ n'a été annulée dans les JOURS_ANTI_ANNULATION_AUTO
 *    derniers jours (arrêt du mode auto pour ce champ) ;
 * 6. le quota `pilotage_modifs_max_jour` (défaut 3) n'est pas atteint — il compte TOUTES les
 *    écritures automatiques du jour (marque `decidePar = "auto_borne"`), tous champs confondus.
 *    Le quota est revérifié ATOMIQUEMENT dans la transaction d'application, sous verrou.
 *
 * On commence par `metaDescription` des articles (PLAN § 11). Aucune cible hors `article`.
 */
import {
  appliquerProposition,
  debutJourneeUtc,
  quotaModifsDepuisValeur,
  CLE_QUOTA_MODIFS,
  DECIDE_PAR_AUTO,
  QUOTA_MODIFS_MAX_JOUR_DEFAUT,
  type MotifApplication,
  type ResultatApplication,
} from "./appliquer";
import { MS_JOUR } from "./journal";
import { modeDepuisValeur, pilotageSeoActif } from "../interrupteur";

export {
  appliquerProposition,
  debutJourneeUtc,
  quotaModifsDepuisValeur,
  CLE_QUOTA_MODIFS,
  DECIDE_PAR_AUTO,
  QUOTA_MODIFS_MAX_JOUR_DEFAUT,
};

export const SEUIL_VALIDATIONS_AUTO = 20;
/** Délai pendant lequel une annulation d'écriture auto ferme le mode pour ce champ. */
export const JOURS_ANTI_ANNULATION_AUTO = 30;

/** `auto_champs` de la valeur brute de la clé `pilotage_seo`. Défaut : [] (tout reste humain). */
export function autoChampsDepuisValeur(valeur: unknown): ReadonlyArray<string> {
  if (typeof valeur !== "object" || valeur === null || Array.isArray(valeur)) return [];
  const brut = (valeur as Record<string, unknown>)["auto_champs"];
  if (!Array.isArray(brut)) return [];
  return brut.filter((c): c is string => typeof c === "string" && c.length > 0);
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

/**
 * Annulations HUMAINES sur ce champ : l'ouverture du mode exige qu'il n'y en ait AUCUNE. Une
 * écriture automatique annulée a sa propre règle, bornée à 30 jours (ci-dessous) : elle ne se
 * confond pas avec un retour arrière humain.
 */
export function compterAnnulationsHumaines(
  prisma: LecteurAutoBorne,
  champ: string,
): Promise<number> {
  return prisma.seoModification.count({
    where: {
      cibleType: "article",
      champ,
      etat: "annulee",
      decidePar: { not: null, notIn: [DECIDE_PAR_AUTO] },
    },
  });
}

/** Annulations d'écritures AUTOMATIQUES sur ce champ dans les 30 derniers jours. */
export function compterAnnulationsAutoRecentes(
  prisma: LecteurAutoBorne,
  champ: string,
  maintenant: Date,
): Promise<number> {
  return prisma.seoModification.count({
    where: {
      cibleType: "article",
      champ,
      etat: "annulee",
      decidePar: DECIDE_PAR_AUTO,
      annuleeLe: {
        gte: new Date(maintenant.getTime() - JOURS_ANTI_ANNULATION_AUTO * MS_JOUR),
      },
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

/**
 * Entrée du chemin d'application P14 quand l'appelant est le mode auto : la liste blanche et le
 * quota viennent d'être relus, et `appliquerProposition` les revérifie de son côté.
 */
export interface ApplicationAutoBornee {
  readonly modificationId: string;
  readonly champsAuto: ReadonlyArray<string>;
  readonly quotaModifs: number;
  readonly maintenant: Date;
}

export type MotifRestant =
  | "mode_non_auto"
  | "arret_urgence"
  | "champ_hors_liste"
  | "validations_insuffisantes"
  | "annulation_passee"
  | "annulation_auto_recente"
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
   * transaction (mêmes gardes : hash, slug, verrou, journal, quota atomique). Appelé avec
   * `decidePar` = auto et la liste blanche de champs.
   */
  readonly appliquer: (e: ApplicationAutoBornee) => Promise<ResultatApplication>;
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
    const champsAuto = autoChampsDepuisValeur(config);
    if (p.cibleType !== "article" || !champsAuto.includes(p.champ)) {
      reste("champ_hors_liste");
      continue;
    }
    // 4 : 20 validations humaines, et AUCUNE annulation humaine sur ce champ.
    if ((await compterValidationsHumaines(d.prisma, p.champ)) < SEUIL_VALIDATIONS_AUTO) {
      reste("validations_insuffisantes");
      continue;
    }
    if ((await compterAnnulationsHumaines(d.prisma, p.champ)) > 0) {
      reste("annulation_passee");
      continue;
    }
    // 5 : une écriture auto annulée récemment ferme le mode auto pour ce champ.
    if ((await compterAnnulationsAutoRecentes(d.prisma, p.champ, d.maintenant)) > 0) {
      reste("annulation_auto_recente");
      continue;
    }
    // 6 : quota du jour, toutes écritures automatiques comprises. Il sera recompté
    // atomiquement dans la transaction d'application.
    const quota = quotaModifsDepuisValeur(await d.lireQuota());
    if ((await compterEcrituresAutoDuJour(d.prisma, d.maintenant)) >= quota) {
      reste("quota_atteint");
      continue;
    }
    const r = await d.appliquer({
      modificationId: p.id,
      champsAuto,
      quotaModifs: quota,
      maintenant: d.maintenant,
    });
    if (r.ok) appliquees += 1;
    else reste(r.motif);
  }
  return { appliquees, restees };
}
