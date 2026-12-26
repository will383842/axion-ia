/**
 * Plan 2027 : réglage de la chaîne éditoriale, voie suivie et plafond EFFECTIF (module PUR).
 * Séparé de `reglages-console` : `selection.ts` lit la marque de l'essai dans celui-ci, et celui-ci
 * lit `selection.ts` (pas de cycle).
 */

import {
  contenusApiParJour,
  fileRelectureMax,
  RESERVE_PILOTAGE_JOUR_USD,
  type ReglageChaine,
} from "../chaine/journee";
import {
  chaineAllumee,
  PLAFOND_COUT_CONTENU_USD,
  roleAllume,
  ROLES_VOIE_API,
} from "../chaine/branchement/selection";
import {
  relectureObligatoire,
  plafondGenerationEffectif,
  type PolitiquesRelecture,
} from "../quality/relecture-obligatoire";
import { COUT_ARTICLE_ESTIME_USD, type BudgetCout } from "./reprise";
import {
  CONTENUS_API_PAR_JOUR_BORNES,
  PLAN_PAR_JOUR,
  validerEntier,
  type ValidationNombre,
} from "./reglages-console";

// ─── Chaîne éditoriale : réglage `chaine_editoriale` écrit depuis la console ────────────────────

/** Nouveau réglage de la chaîne : on garde `sujetsParJour`, on ne change que ce qui est demandé. */
export function reglageChaineModifie(
  avant: ReglageChaine,
  changement: { readonly actif?: boolean; readonly contenusApiParJour?: number },
): ReglageChaine {
  return {
    actif: changement.actif ?? avant.actif,
    sujetsParJour: avant.sujetsParJour,
    // Le réglage de file de relecture (C31) survit à un changement d'interrupteur ou de plafond.
    ...(avant.fileRelectureMax !== undefined ? { fileRelectureMax: avant.fileRelectureMax } : {}),
    ...(changement.contenusApiParJour !== undefined
      ? { contenusApiParJour: changement.contenusApiParJour }
      : avant.contenusApiParJour !== undefined
        ? { contenusApiParJour: avant.contenusApiParJour }
        : {}),
  };
}

export type VoieSuivie =
  | { readonly voie: "chaine"; readonly message: string }
  | {
      readonly voie: "ancien_generateur";
      readonly raison: "serveur_eteint" | "console_eteinte" | "role_eteint";
      readonly message: string;
    };

/**
 * Voie que suivra un sujet du plan : la chaîne seulement si l'interrupteur du serveur, l'interrupteur
 * de la console ET tous les rôles de la voie API sont allumés ; sinon l'ancien générateur (relecture
 * humaine obligatoire dans les deux cas).
 */
export function voieSuivie(
  env: Readonly<Record<string, string | undefined>>,
  reglage: ReglageChaine,
): VoieSuivie {
  if (!chaineAllumee(env)) {
    return {
      voie: "ancien_generateur",
      raison: "serveur_eteint",
      message:
        "Ancien générateur : l'interrupteur du serveur CONTENT_CHAINE_EDITORIALE n'est pas à « true ».",
    };
  }
  if (!reglage.actif) {
    return {
      voie: "ancien_generateur",
      raison: "console_eteinte",
      message: "Ancien générateur : l'interrupteur de la chaîne, dans la console, est éteint.",
    };
  }
  const manquants = ROLES_VOIE_API.filter((r) => !roleAllume(r, env));
  if (manquants.length > 0) {
    return {
      voie: "ancien_generateur",
      raison: "role_eteint",
      message: `Ancien générateur : rôle(s) éteint(s) sur le serveur : ${manquants
        .map((r) => `CONTENT_CHAINE_ROLE_${r.toUpperCase()}`)
        .join(", ")}.`,
    };
  }
  return { voie: "chaine", message: "Chaîne éditoriale : tous les interrupteurs sont allumés." };
}

/** Plafond de la voie API : entier de 0 à 20, sinon refus avec message (rien n'est corrigé en silence). */
export function validerContenusApi(brut: unknown): ValidationNombre {
  return validerEntier(brut, "Contenus par la voie API par jour", CONTENUS_API_PAR_JOUR_BORNES);
}

// ─── Plafond EFFECTIF du plan, et ce qui le bride ──────────────────────────────────────────────

export interface LimitePlan {
  readonly nom: string;
  /** Places par jour que cette limite laisse (`null` = ne s'applique pas / non limitant). */
  readonly valeur: number | null;
  readonly detail: string;
  /** Vrai pour la ou les limites égales au plafond effectif. */
  readonly bride: boolean;
}

export interface PlafondEffectifPlan {
  readonly effectif: number;
  readonly limites: ReadonlyArray<LimitePlan>;
  /** Noms de ce qui bride (vide si le plafond effectif vient du seul réglage « par jour »). */
  readonly bridePar: ReadonlyArray<string>;
}

export interface EntreesPlafondEffectif {
  readonly parJourPlan: number;
  readonly generation: number | null;
  readonly budgetUsd: number;
  /** Dépense maximale d'un contenu (`coutMaxParContenuUsd` du worker) ; absent = 3 $. */
  readonly coutMaxParContenuUsd?: number;
  /** Budget RESTANT du plan (règle de `lireBudgetPlan365`), utilisé hors chaîne ; `undefined` = non fourni. */
  readonly budgetRestant?: BudgetCout | "non_applicable" | null;
  readonly relectureObligatoire: boolean;
  readonly articlesMaxJourSousRelecture: number;
  readonly voie: VoieSuivie;
  readonly reglageChaine: ReglageChaine;
  readonly enAttenteRelecture: number;
  readonly publicationAutoAllumee: boolean;
  /** `MAX_PUBLISH_PER_DAY` appliqué (`null` = montée en charge automatique, non chiffrée). */
  readonly publicationParJour: number | null;
}

/**
 * Plafond général de génération tel que l'orchestrateur l'applique AU PLAN : la bride de 3 de la
 * relecture obligatoire est levée quand `CONTENT_PLAN_365_PUBLICATION_AUTO` est allumé
 * (`plafondGenerationEffectif(…, publicationAuto)`, comme dans le worker).
 */
export function generationEffectivePlan(
  capGeneration: number | null,
  politiques: PolitiquesRelecture | null | undefined,
  publicationAutoAllumee: boolean,
): number {
  return plafondGenerationEffectif(
    capGeneration === null ? {} : { maxPerDay: capGeneration },
    politiques,
    publicationAutoAllumee,
  );
}

/** La relecture obligatoire bride-t-elle le plan ? Non si la publication automatique du plan est allumée. */
export function relectureBrideLePlan(
  politiques: PolitiquesRelecture | null | undefined,
  publicationAutoAllumee: boolean,
): boolean {
  return !publicationAutoAllumee && relectureObligatoire(politiques);
}

/** Places par jour que laisse le budget RESTANT hors chaîne (`budgetPermetUnArticle` : jour ET mois). */
function placesSurBudgetRestant(b: BudgetCout | "non_applicable" | null): number | null {
  if (b === "non_applicable") return null;
  if (b === null || !Number.isFinite(b.resteJourUsd) || !Number.isFinite(b.resteMoisUsd)) return 0;
  return Math.max(
    0,
    Math.floor(Math.min(b.resteJourUsd, b.resteMoisUsd) / COUT_ARTICLE_ESTIME_USD),
  );
}

/**
 * Plafond EFFECTIF du plan : le plus petit de toutes les limites qui s'appliquent, avec le NOM de
 * chacune. Remplace le « 5 » écrit en dur : l'écran dit ce qui laisse passer combien, et qui bride.
 */
export function plafondEffectifPlan(e: EntreesPlafondEffectif): PlafondEffectifPlan {
  const coutMax = e.coutMaxParContenuUsd ?? PLAFOND_COUT_CONTENU_USD;
  const brut: Array<Omit<LimitePlan, "bride">> = [
    {
      nom: "Cadence du plan (sujets par jour)",
      valeur: e.parJourPlan,
      detail:
        "réglage de la console, sinon variable CONTENT_PLAN_365_PAR_JOUR, sinon 5 ; 20 au plus.",
    },
    {
      nom: "Plafond général de génération",
      valeur: e.generation,
      detail: "daily_generation_cap, tous types de contenus confondus.",
    },
    {
      nom: "Relecture obligatoire",
      valeur: e.relectureObligatoire ? e.articlesMaxJourSousRelecture : null,
      detail: e.relectureObligatoire
        ? "règle de sécurité : au plus ce nombre d'articles par jour tant que la relecture humaine est exigée."
        : "levée : ne bride pas.",
    },
    {
      nom: "Voie API de la chaîne",
      valeur: e.voie.voie === "chaine" ? contenusApiParJour(e.reglageChaine) : null,
      detail:
        e.voie.voie === "chaine"
          ? "contenusApiParJour de la chaîne : places du jour de la voie API."
          : "la chaîne n'est pas la voie suivie : ne bride pas.",
    },
    {
      nom: "File de relecture",
      valeur: Math.max(0, fileRelectureMax(e.reglageChaine) - e.enAttenteRelecture),
      detail: `${e.enAttenteRelecture} contenu(x) en attente sur ${fileRelectureMax(e.reglageChaine)} : on ne produit pas plus vite qu'on ne relit.`,
    },
    e.voie.voie === "chaine"
      ? {
          nom: "Budget par jour",
          valeur: Math.max(0, Math.floor((e.budgetUsd - RESERVE_PILOTAGE_JOUR_USD) / coutMax)),
          detail: `${e.budgetUsd} $ moins ${RESERVE_PILOTAGE_JOUR_USD} $ réservés au pilotage, à ${coutMax} $ maximum par contenu (formule de la chaîne).`,
        }
      : {
          nom: "Budget par jour",
          valeur: e.budgetRestant === undefined ? null : placesSurBudgetRestant(e.budgetRestant),
          detail:
            e.budgetRestant === undefined || e.budgetRestant === "non_applicable"
              ? "ancien générateur : budget restant non limitant ici (règle du plan sur le budget restant)."
              : `ancien générateur : budget restant du jour et du mois, à ${COUT_ARTICLE_ESTIME_USD} $ estimés par article.`,
        },
    {
      nom: "Publication par jour (MAX_PUBLISH_PER_DAY)",
      valeur: e.publicationAutoAllumee ? e.publicationParJour : null,
      detail: e.publicationAutoAllumee
        ? "plafond de publication appliqué à la publication automatique."
        : "publication automatique éteinte : un humain publie, ne bride pas la génération.",
    },
  ];
  const chiffrees = brut.flatMap((l) => (l.valeur === null ? [] : [l.valeur]));
  const effectif = chiffrees.length === 0 ? 0 : Math.min(...chiffrees);
  const limites = brut.map((l) => ({ ...l, bride: l.valeur !== null && l.valeur === effectif }));
  return { effectif, limites, bridePar: limites.filter((l) => l.bride).map((l) => l.nom) };
}

/** La variable `CONTENT_PLAN_365_PAR_JOUR` est-elle un entier dans les bornes ? (sinon `cadencePlan365` l'ignore) */
export function parJourEnvValide(brut: string | undefined): boolean {
  if (brut === undefined || !/^\d+$/.test(brut.trim())) return false;
  const n = Number(brut.trim());
  return n >= PLAN_PAR_JOUR.min && n <= PLAN_PAR_JOUR.max;
}

/** Valeur présente mais hors bornes (donc ignorée au profit de 5) : rendue pour l'écran, sinon `null`. */
export function parJourEnvHorsBornes(brut: string | undefined): string | null {
  if (brut === undefined || brut.trim() === "") return null;
  return parJourEnvValide(brut) ? null : brut.trim();
}
