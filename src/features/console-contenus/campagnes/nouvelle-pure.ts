// Formulaire « Nouvelle campagne » (F159) : tout le calcul, PUR (aucune base, aucun import Next).
//
// Les 5 champs du formulaire (thème, familles, nombre, rythme, début) deviennent une ou deux entrées
// de `createCampaignFromWizard` et un récapitulatif chiffré. Le serveur recalcule TOUT à partir des
// 5 champs : le récapitulatif n'est qu'un affichage, aucune valeur cachée n'est crue.
//
// Faits du code qui fixent ces choix (plan F159) :
//  - une campagne ne produit pas d'Actualité (`blog_from_rss` exclu) : les actus viennent du RSS ;
//  - Guides + Villes dans UNE campagne ancrerait tous les guides sur des villes : on en crée DEUX ;
//  - audience, activité et secteur client sont tirés dans une fenêtre contiguë : on n'envoie que des
//    valeurs à CLÉ UNIQUE.

import { z } from "zod";
import { CLIENT_SECTORS } from "@/content/sectors";
import { REGIONS } from "@/content/regions";
import { coutAfficheUsd } from "@/server/content-gen/shared/cout-affiche";
import {
  evaluerDepense,
  type AvertissementDepense,
} from "@/server/content-gen/campaigns/confirmation-depense";
import { buildWeightedSequence } from "@/server/content-gen/scheduler/type-sequence";
import {
  ajouteJours,
  aujourdhuiParis,
  debutSemaineLundi,
  ecartJours,
  minuitParisEnUtc,
} from "../dates-paris";
import type { CampaignWizardInput } from "@/server/actions/content-gen/campaign-wizard";
import { RESERVATION_PAR_CONTENU_USD } from "@/server/content-gen/chaine/journee";
import { OFFRE_JOURNEE_IA } from "@/server/content-gen/campaigns/titres-regles";

// ─── Bornes et défauts ───────────────────────────────────────────────────────

export const NOMBRE_DEFAUT = 20;
export const NOMBRE_MIN = 1;
/** 450 = 30 jours × 15 par jour : la plus grosse campagne que le formulaire accepte. */
export const NOMBRE_MAX = 450;
export const RYTHMES = [1, 2, 3, 5, 10, 15] as const;
export type Rythme = (typeof RYTHMES)[number];
export const RYTHME_DEFAUT: Rythme = 1;
export const JOURS_MAX_AVANT_DEBUT = 365;
/**
 * Réservation maximale par contenu par défaut : la constante de la chaîne (3 $), jamais recopiée. La
 * valeur du moment vient du contexte (`coutMaxParContenuUsd`), lue par le serveur.
 */
export const COUT_MAX_PAR_CONTENU_USD = RESERVATION_PAR_CONTENU_USD;
/** Part des villes quand les deux familles sont cochées. */
export const PART_VILLES = 0.25;

// ─── Thèmes (liste fermée) ───────────────────────────────────────────────────

export type ServiceSector =
  "interventions_formations" | "audits" | "implementations" | "un_a_un" | "sites_web_augmentes";

type ChampsTheme = Pick<
  CampaignWizardInput,
  "serviceSector" | "serviceSectorWeights" | "targetSecteurWeights" | "audienceMix"
>;

interface Theme {
  readonly id: string;
  readonly groupe: "offre" | "activite" | "secteur" | "public";
  readonly label: string;
  readonly champs: ChampsTheme;
}

const ACTIVITES: ReadonlyArray<readonly [ServiceSector, string]> = [
  ["interventions_formations", "Former les équipes"],
  ["audits", "Faire le point (audit)"],
  ["implementations", "Automatiser"],
  ["un_a_un", "Accompagnement personnel"],
  ["sites_web_augmentes", "Sites web"],
];

// Activité par défaut des thèmes « Secteur » et « Pour qui » : l'audit est la porte d'entrée commune.
const ACTIVITE_PAR_DEFAUT: ServiceSector = "audits";

const PUBLICS: ReadonlyArray<
  readonly [string, string, ChampsTheme["audienceMix"], ChampsTheme["targetSecteurWeights"]]
> = [
  ["tpe", "TPE", { "TPE:entreprise_privee": 100 }, undefined],
  ["pme", "PME", { "PME:entreprise_privee": 100 }, undefined],
  // Pas de type « fédération » dans les types d'organisation : association est le plus proche.
  ["associations", "Associations et fédérations", { "PME:association": 100 }, undefined],
  ["collectivites", "Collectivités", { "PME:collectivite": 100 }, { collectivites_public: 100 }],
];

export const THEME_JOURNEE_IA = "offre:journee-ia";

export const THEMES: ReadonlyArray<Theme> = [
  // Rattachement « formation » : le plus proche pour cette offre (classement, base de connaissances).
  {
    id: THEME_JOURNEE_IA,
    groupe: "offre",
    label: "Journée IA",
    champs: {
      serviceSector: "interventions_formations",
      audienceMix: { "PME:entreprise_privee": 50, "TPE:entreprise_privee": 50 },
    },
  },
  // Toutes les activités à poids égal : l'orchestrateur tire l'activité par article (axe 2).
  {
    id: "activite:toutes",
    groupe: "activite",
    label: "Toutes les activités",
    champs: {
      serviceSector: ACTIVITE_PAR_DEFAUT,
      serviceSectorWeights: Object.fromEntries(ACTIVITES.map(([v]) => [v, 20])) as NonNullable<
        ChampsTheme["serviceSectorWeights"]
      >,
    },
  },
  ...ACTIVITES.map(([valeur, label]): Theme => ({
    id: `activite:${valeur}`,
    groupe: "activite",
    label,
    champs: { serviceSector: valeur },
  })),
  ...CLIENT_SECTORS.map((s): Theme => ({
    id: `secteur:${s.slug}`,
    groupe: "secteur",
    label: s.labelFr,
    champs: { serviceSector: ACTIVITE_PAR_DEFAUT, targetSecteurWeights: { [s.slug]: 100 } },
  })),
  ...PUBLICS.map(([cle, label, audience, secteur]): Theme => ({
    id: `public:${cle}`,
    groupe: "public",
    label,
    champs: {
      serviceSector: ACTIVITE_PAR_DEFAUT,
      audienceMix: audience,
      ...(secteur ? { targetSecteurWeights: secteur } : {}),
    },
  })),
];

export const TITRE_GROUPE_THEME: Readonly<Record<Theme["groupe"], string>> = {
  offre: "Offre",
  activite: "Activité",
  secteur: "Secteur",
  public: "Pour qui",
};

const THEME_PAR_ID: ReadonlyMap<string, Theme> = new Map(THEMES.map((t) => [t.id, t]));

// ─── Familles → types et poids (somme 100) ───────────────────────────────────

export type FamilleCampagne = "guides" | "villes";

export const POIDS_GUIDES: Readonly<Record<string, number>> = {
  pain_point_solution: 30,
  blog_from_keywords: 25,
  guide_pilier: 20,
  calculator_roi: 15,
  qa_derived: 10,
};

export const POIDS_VILLES: Readonly<Record<string, number>> = {
  how_to_x_in_y: 50,
  case_study_local: 30,
  faq_geo: 20,
};

export const POIDS_PAR_FAMILLE: Readonly<
  Record<FamilleCampagne, Readonly<Record<string, number>>>
> = {
  guides: POIDS_GUIDES,
  villes: POIDS_VILLES,
};

export const LIBELLE_TYPE: Readonly<Record<string, string>> = {
  pain_point_solution: "problème → solution",
  blog_from_keywords: "réponses à une question",
  guide_pilier: "guides de fond",
  calculator_roi: "calculs de gain",
  qa_derived: "question-réponse",
  how_to_x_in_y: "tutoriels locaux",
  case_study_local: "démarches par secteur",
  faq_geo: "questions locales",
};

/** Au singulier : « 1 guide de fond », jamais « 1 guides de fond ». */
const LIBELLE_TYPE_SINGULIER: Readonly<Record<string, string>> = {
  blog_from_keywords: "réponse à une question",
  guide_pilier: "guide de fond",
  calculator_roi: "calcul de gain",
  how_to_x_in_y: "tutoriel local",
  case_study_local: "démarche par secteur",
  faq_geo: "question locale",
};

const LIBELLE_FAMILLE: Readonly<Record<FamilleCampagne, string>> = {
  guides: "Guides",
  villes: "Villes",
};

// ─── Lecture et validation des 5 champs ──────────────────────────────────────

export interface ChampsBruts {
  readonly theme?: string | undefined;
  readonly famille?: ReadonlyArray<string> | undefined;
  readonly region?: string | undefined;
  readonly nombre?: string | undefined;
  readonly rythme?: string | undefined;
  readonly debut?: string | undefined;
  /** Rythme affiché au récapitulatif (champ caché de contrôle). */
  readonly rythmeAffiche?: string | undefined;
  /** Relecture obligatoire affichée au récapitulatif, « 1 » ou « 0 » (champ caché de contrôle). */
  readonly relectureAffiche?: string | undefined;
  /** Montant maximal affiché au récapitulatif (champ caché de contrôle). */
  readonly maxAffiche?: string | undefined;
  /** « 1 » si le récapitulatif annonçait une campagne réduite aux guides (champ caché de contrôle). */
  readonly guidesSeulsAffiche?: string | undefined;
  /** Jeton à usage unique du récapitulatif. */
  readonly jeton?: string | undefined;
}

export interface EntreesNouvelle {
  readonly theme: string;
  readonly familles: ReadonlyArray<FamilleCampagne>;
  /** Slug de région, ou `null` = toute la France. Ignorée si Villes n'est pas cochée. */
  readonly region: string | null;
  readonly nombre: number;
  readonly rythme: Rythme;
  /** Jour de Paris « AAAA-MM-JJ ». */
  readonly debut: string;
}

const SCHEMA_ENTREES = z
  .object({
    theme: z.string().refine((t) => THEME_PAR_ID.has(t), { message: "Choisissez un thème." }),
    familles: z.array(z.enum(["guides", "villes"])).min(1, "Cochez au moins une famille."),
    region: z.string().min(1).max(60).nullable(),
    nombre: z
      .number({ message: "Indiquez un nombre d'articles." })
      .int("Le nombre d'articles doit être entier.")
      .min(NOMBRE_MIN, `Au moins ${NOMBRE_MIN} article.`)
      .max(NOMBRE_MAX, `Au plus ${NOMBRE_MAX} articles ; au-delà, utilisez l'assistant complet.`),
    rythme: z.custom<Rythme>((v) => (RYTHMES as ReadonlyArray<unknown>).includes(v), {
      message: `Le rythme est de ${RYTHMES.join(", ")} par jour au plus.`,
    }),
    debut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Indiquez une date de début."),
  })
  .strict();

/** Lundi prochain (strictement après aujourd'hui), jour de Paris : début proposé par défaut. */
export function debutParDefaut(maintenant: Date): string {
  return ajouteJours(debutSemaineLundi(aujourdhuiParis(maintenant)), 7);
}

function nombreEntier(s: string | undefined, defaut: number): number {
  if (s === undefined || s.trim() === "") return defaut;
  return /^-?\d+$/.test(s.trim()) ? Number(s.trim()) : Number.NaN;
}

/** Champs bruts depuis des paires clé/valeur (URL ou formulaire) : `famille` peut se répéter. */
export function champsDepuisPaires(paires: Iterable<readonly [string, unknown]>): ChampsBruts {
  const un: Record<string, string> = {};
  const familles: string[] = [];
  for (const [k, v] of paires) {
    if (typeof v !== "string") continue;
    if (k === "famille") familles.push(v);
    else if (!(k in un)) un[k] = v;
  }
  return {
    theme: un["theme"],
    famille: familles,
    region: un["region"],
    nombre: un["nombre"],
    rythme: un["rythme"],
    debut: un["debut"],
    rythmeAffiche: un["rythmeAffiche"],
    relectureAffiche: un["relectureAffiche"],
    maxAffiche: un["maxAffiche"],
    guidesSeulsAffiche: un["guidesSeulsAffiche"],
    jeton: un["jeton"],
  };
}

export type LectureEntrees =
  | { readonly ok: true; readonly entrees: EntreesNouvelle }
  | { readonly ok: false; readonly erreurs: ReadonlyArray<string> };

/**
 * Valide les 5 champs (chaînes de l'URL ou du formulaire). Une valeur forgée est REFUSÉE, jamais
 * corrigée en silence. Défauts : 20 articles, 1 par jour, lundi prochain ; le thème n'en a pas.
 */
export function lireEntrees(brut: ChampsBruts, maintenant: Date): LectureEntrees {
  const erreurs: string[] = [];
  const famillesBrutes = (brut.famille ?? []).filter((f) => f !== "");
  if (famillesBrutes.includes("actus") || famillesBrutes.includes("actualites")) {
    erreurs.push(
      "Les actualités ne s'écrivent pas par une campagne : elles viennent des sources, 5 par semaine au plus (Réglages).",
    );
  }
  const regionBrute = (brut.region ?? "").trim();
  const candidat = {
    theme: brut.theme ?? "",
    familles: [...new Set(famillesBrutes)],
    region: regionBrute === "" || regionBrute === "toute" ? null : regionBrute,
    nombre: nombreEntier(brut.nombre, NOMBRE_DEFAUT),
    rythme: nombreEntier(brut.rythme, RYTHME_DEFAUT),
    debut: brut.debut && brut.debut.trim() !== "" ? brut.debut.trim() : debutParDefaut(maintenant),
  };
  // La case Actualités n'est pas une famille : on ne la laisse pas passer pour une autre erreur.
  const sansActus = {
    ...candidat,
    familles: candidat.familles.filter((f) => f !== "actus" && f !== "actualites"),
  };
  const r = SCHEMA_ENTREES.safeParse(sansActus);
  if (!r.success) {
    for (const i of r.error.issues) erreurs.push(i.message);
  } else {
    if (r.data.region !== null && !REGIONS.some((x) => x.slug === r.data.region)) {
      erreurs.push("Cette région n'existe pas.");
    }
    const aujourdhui = aujourdhuiParis(maintenant);
    const jour = new Date(`${r.data.debut}T00:00:00.000Z`);
    if (Number.isNaN(jour.getTime()) || jour.toISOString().slice(0, 10) !== r.data.debut) {
      erreurs.push("Cette date de début n'existe pas.");
    } else if (r.data.debut < aujourdhui) {
      erreurs.push("Le début ne peut pas être dans le passé.");
    } else if (ecartJours(aujourdhui, r.data.debut) > JOURS_MAX_AVANT_DEBUT) {
      erreurs.push(`Le début doit tomber dans les ${JOURS_MAX_AVANT_DEBUT} prochains jours.`);
    }
  }
  if (erreurs.length > 0 || !r.success) return { ok: false, erreurs };
  return { ok: true, entrees: r.data as EntreesNouvelle };
}

// ─── Contexte (lu par le serveur) et plan ────────────────────────────────────

export interface VilleCandidate {
  readonly slug: string;
  readonly region: string;
  readonly population: number;
  /** Articles déjà demandés pour cette ville (hors échecs et annulations). */
  readonly articles: number;
}

export interface ContexteNouvelle {
  readonly maintenant: Date;
  /** Villes INDEXÉES (toutes régions) ; le filtre de région est fait ici. */
  readonly villes: ReadonlyArray<VilleCandidate>;
  /** Plafond effectif de génération par jour (relecture obligatoire comprise). */
  readonly plafondGenerationJour: number;
  /** Somme des `dailyArticles` des campagnes en cours ou programmées. */
  readonly dejaUtiliseJour: number;
  /** Dépense maximale d'un contenu, réglages du worker compris ; absent = 3 $. */
  readonly coutMaxParContenuUsd?: number;
  /** Budget du jour en dollars ; `null` = inconnu. */
  readonly budgetJour: { readonly valeur: number | null; readonly brideur: string } | null;
  /** Dépense du jour ; absent = 0, `null` = registre illisible. */
  readonly depenseJourUsd?: number | null;
  readonly resteJourClaudeUsd?: number | null;
  /** Reste du mois ; absent ou `null` = non connu. */
  readonly resteMoisUsd?: number | null;
  readonly relectureObligatoire: boolean;
}

export type EntreeCampagne = Omit<CampaignWizardInput, "action">;

export interface CampagnePlanifiee {
  readonly famille: FamilleCampagne;
  readonly input: EntreeCampagne;
  readonly nombre: number;
  readonly rythme: number;
  readonly debutJour: string;
  readonly dureeJours: number;
  readonly parType: ReadonlyArray<{ type: string; libelle: string; nombre: number }>;
  readonly coutEstimeUsd: number;
  readonly villes: ReadonlyArray<string>;
}

export interface Recapitulatif {
  readonly nombreTotal: number;
  readonly resume: string;
  readonly coutEstimeUsd: number;
  readonly coutMaxUsd: number;
  /** Dépense maximale d'un contenu qui a servi au calcul. */
  readonly coutMaxParContenuUsd: number;
  readonly rythmeDemande: Rythme;
  readonly rythmeReel: number;
  readonly dejaUtiliseJour: number;
  readonly plafondGenerationJour: number;
  readonly debutJour: string;
  /** Jour où la dernière production est attendue (dernier jour de production). */
  readonly finEstimeeJour: string;
  /** Vrai si le rythme réel est inférieur au rythme demandé. */
  readonly finAuPlusTot: boolean;
  readonly relectureObligatoire: boolean;
  /** Villes cochée avec Guides, mais plus aucune ville sans article : guides seulement. */
  readonly guidesSeuls: boolean;
  readonly alertes: ReadonlyArray<string>;
  /** Dépense à confirmer par une case cochée ; `null` = rien à confirmer. */
  readonly avertissement: AvertissementDepense | null;
}

export type Plan =
  | {
      readonly ok: true;
      readonly campagnes: ReadonlyArray<CampagnePlanifiee>;
      readonly recap: Recapitulatif;
    }
  | { readonly ok: false; readonly message: string };

/** Comptage par type du tirage que fera l'orchestrateur (même fonction). */
export function repartitionParType(
  poids: Readonly<Record<string, number>>,
  n: number,
): Array<{ type: string; libelle: string; nombre: number }> {
  const compte = new Map<string, number>();
  for (const t of buildWeightedSequence({ ...poids }, n)) compte.set(t, (compte.get(t) ?? 0) + 1);
  return [...compte.entries()]
    .map(([type, nombre]) => {
      const singulier = nombre === 1 ? LIBELLE_TYPE_SINGULIER[type] : undefined;
      return { type, libelle: singulier ?? LIBELLE_TYPE[type] ?? type, nombre };
    })
    .sort((a, b) => b.nombre - a.nombre || a.type.localeCompare(b.type));
}

/** Villes retenues : région (aucune exclusion : Grenoble comme les autres) ; celles sans article d'abord, puis les plus peuplées. */
export function choisirVilles(
  villes: ReadonlyArray<VilleCandidate>,
  region: string | null,
): VilleCandidate[] {
  return villes
    .filter((v) => region === null || v.region === region)
    .sort(
      (a, b) =>
        Number(a.articles > 0) - Number(b.articles > 0) ||
        b.population - a.population ||
        a.slug.localeCompare(b.slug),
    );
}

const MOIS = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });

/** « Comptabilité · Guides · janvier 2027 » : 2 à 120 caractères. */
export function nomCampagne(theme: Theme, famille: FamilleCampagne, debutJour: string): string {
  const mois = MOIS.format(new Date(`${debutJour}T12:00:00.000Z`));
  return `${theme.label} · ${LIBELLE_FAMILLE[famille]} · ${mois}`.slice(0, 120);
}

/** Répartition du rythme entre les deux campagnes ; `suite` = Villes commence quand Guides finit. */
function repartirRythme(r: number): { guides: number; villes: number; suite: boolean } {
  if (r <= 1) return { guides: 1, villes: 1, suite: true };
  if (r === 2) return { guides: 1, villes: 1, suite: false };
  if (r === 3) return { guides: 2, villes: 1, suite: false };
  // Au-delà : la part des villes suit PART_VILLES, le reste va aux guides (somme = r).
  const villes = Math.max(1, Math.round(r * PART_VILLES));
  return { guides: r - villes, villes, suite: false };
}

function construire(
  theme: Theme,
  famille: FamilleCampagne,
  n: number,
  rythme: number,
  debutJour: string,
  villes: ReadonlyArray<string>,
): CampagnePlanifiee {
  const poids = POIDS_PAR_FAMILLE[famille];
  const input: EntreeCampagne = {
    ...theme.champs,
    name: nomCampagne(theme, famille, debutJour),
    dailyArticles: rythme,
    targetPerCity: 1,
    villeScopeMode: famille === "villes" ? "custom_subset" : "global_queue",
    customVilleSlugs: [...villes],
    startDate: minuitParisEnUtc(debutJour).toISOString(),
    mixMode: "percentage",
    contentTypeWeights: { ...poids },
    villeSurroundingMode: "none",
    durationMode: "fixed",
    totalTargetCount: n,
    estimatedCostUsd: coutAfficheUsd(n),
  } as EntreeCampagne;
  return {
    famille,
    input,
    nombre: n,
    rythme,
    debutJour,
    dureeJours: Math.ceil(n / rythme),
    parType: repartitionParType(poids, n),
    coutEstimeUsd: coutAfficheUsd(n),
    villes: [...villes],
  };
}

/** Plus grand nombre d'articles (Guides + Villes) dont la part de villes tient dans `libres` villes. */
function nombreMaxAvecGuides(libres: number): number {
  for (let n = NOMBRE_MAX; n >= 2; n -= 1) {
    if (Math.max(1, Math.round(n * PART_VILLES)) <= libres) return n;
  }
  return 0;
}

/**
 * Réservation maximale du jour : (rythme déjà engagé + rythme du plan) × coût maximal
 * d'un contenu (3 $ par défaut). UNE formule, partout.
 */
export function reservationJourUsd(
  ctx: Pick<ContexteNouvelle, "dejaUtiliseJour" | "coutMaxParContenuUsd">,
  rythmeTotal: number,
): number {
  return (
    (ctx.dejaUtiliseJour + rythmeTotal) * (ctx.coutMaxParContenuUsd ?? COUT_MAX_PAR_CONTENU_USD)
  );
}

/**
 * Rythme SIMULTANÉ maximal du plan : le plus grand total de rythmes des campagnes actives le même
 * jour. Guides puis Villes « à la suite » ne produisent jamais ensemble (maximum, pas somme) ;
 * en parallèle, les rythmes s'additionnent.
 */
export function rythmeSimultaneDuPlan(
  campagnes: ReadonlyArray<{
    readonly rythme: number;
    readonly debutJour: string;
    readonly dureeJours: number;
  }>,
): number {
  let max = 0;
  for (const ref of campagnes) {
    // Le maximum est atteint un jour de début de campagne.
    let somme = 0;
    for (const c of campagnes) {
      const decalage = ecartJours(c.debutJour, ref.debutJour);
      if (decalage >= 0 && decalage < c.dureeJours) somme += c.rythme;
    }
    max = Math.max(max, somme);
  }
  return max;
}

/**
 * Alerte de budget d'un LANCEMENT : le rythme simultané du plan, ajouté à ce que les autres campagnes
 * engagent déjà, réserve (3 $ par contenu par défaut) plus que le budget du jour. JAMAIS un refus :
 * le coût n'est pas bloquant, il se confirme (`confirmation-depense`). `null` = rien à signaler.
 */
export function alerteBudget(
  ctx: Pick<ContexteNouvelle, "budgetJour" | "dejaUtiliseJour" | "coutMaxParContenuUsd">,
  rythmeTotal: number,
): string | null {
  const budget = ctx.budgetJour?.valeur;
  if (budget == null || !Number.isFinite(budget) || budget <= 0) {
    return "Budget du jour non réglé.";
  }
  const reserve = reservationJourUsd(ctx, rythmeTotal);
  if (reserve <= budget) return null;
  return `Budget du jour : ${ctx.dejaUtiliseJour + rythmeTotal} par jour (autres campagnes comprises) réserve jusqu'à ${USD(reserve)}, au-dessus du budget de ${USD(budget)} (fixé par ${ctx.budgetJour?.brideur ?? "le serveur"}).`;
}

/** Ce qui reste du budget du jour ; `null` = non connu (budget non réglé ou registre illisible). */
export function resteJourUsd(
  ctx: Pick<ContexteNouvelle, "budgetJour" | "depenseJourUsd" | "resteJourClaudeUsd">,
): number | null {
  const budget = ctx.budgetJour?.valeur;
  if (budget == null || !Number.isFinite(budget) || budget <= 0) return null;
  if (ctx.depenseJourUsd === null) return null;
  const reste = Math.max(0, budget - (ctx.depenseJourUsd ?? 0));
  return ctx.resteJourClaudeUsd == null ? reste : Math.min(reste, ctx.resteJourClaudeUsd);
}

/** Refus « plafond commun épuisé » : même phrase pour le formulaire court et le contrôle commun. */
export function messagePlafondEpuise(plafond: number, deja: number, reprise = false): string {
  const suite = reprise
    ? "la reprendre le dépasserait. Libérez du rythme."
    : "lancer le dépasserait. Gardez la campagne en brouillon, ou libérez du rythme.";
  return `Le plafond commun de ${plafond} par jour est déjà épuisé par les autres campagnes (${deja}) : ${suite}`;
}

const LONGUEUR_MAX_RETOUR = 60;

/**
 * Valeurs recopiées dans l'URL de retour (et relues pour préremplir) : bornées à 60 caractères,
 * 2 familles au plus, chaque champ revalidé par liste blanche. Ce qui n'y est pas est laissé vide.
 */
export function assainirChamps(c: ChampsBruts): ChampsBruts {
  const court = (v: string | undefined): string | undefined =>
    v === undefined ? undefined : v.slice(0, LONGUEUR_MAX_RETOUR);
  const theme = court(c.theme);
  const region = court(c.region);
  const nombre = court(c.nombre);
  const rythme = court(c.rythme);
  const debut = court(c.debut);
  const familles = [...new Set(c.famille ?? [])]
    .filter((f) => f === "guides" || f === "villes")
    .slice(0, 2);
  return {
    theme: theme !== undefined && THEME_PAR_ID.has(theme) ? theme : undefined,
    famille: familles,
    region:
      region !== undefined && (region === "toute" || REGIONS.some((r) => r.slug === region))
        ? region
        : undefined,
    nombre: nombre !== undefined && /^\d{1,3}$/.test(nombre) ? nombre : undefined,
    rythme: rythme !== undefined && /^(1|2|3|5|10|15)$/.test(rythme) ? rythme : undefined,
    debut: debut !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(debut) ? debut : undefined,
  };
}

const USD = (v: number): string => `${Number.isInteger(v) ? v : v.toFixed(2).replace(".", ",")} $`;

export type PlanJourneeIA =
  | { readonly ok: true; readonly input: EntreeCampagne }
  | { readonly ok: false; readonly message: string };

/**
 * Campagne « Journée IA » : une seule, des guides, un article par titre. Aucune lecture de
 * contexte : rien n'est lancé ici, le coût et le rythme réel sont vus à l'écran « Lancer ».
 */
export function planifierJourneeIA(
  entrees: EntreesNouvelle,
  titres: ReadonlyArray<string>,
): PlanJourneeIA {
  const theme = THEME_PAR_ID.get(entrees.theme);
  if (!theme || theme.id !== THEME_JOURNEE_IA) {
    return { ok: false, message: "Choisissez un thème." };
  }
  if (entrees.familles.includes("villes")) {
    return {
      ok: false,
      message: "La campagne Journée IA n'écrit que des guides : décochez Villes.",
    };
  }
  return {
    ok: true,
    input: {
      ...theme.champs,
      name: nomCampagne(theme, "guides", entrees.debut),
      dailyArticles: entrees.rythme,
      targetPerCity: 1,
      villeScopeMode: "global_queue",
      customVilleSlugs: [],
      startDate: minuitParisEnUtc(entrees.debut).toISOString(),
      mixMode: "percentage",
      contentTypeWeights: { blog_from_title: 100 },
      searchIntentMix: { informational: 70, commercial_investigation: 30 },
      villeSurroundingMode: "none",
      durationMode: "fixed",
      totalTargetCount: titres.length,
      estimatedCostUsd: coutAfficheUsd(titres.length),
      listeTitres: { offre: OFFRE_JOURNEE_IA, titres: [...titres] },
    } as EntreeCampagne,
  };
}

/**
 * Plan complet : 1 ou 2 entrées pour `createCampaignFromWizard` et le récapitulatif.
 * Refus renvoyés (jamais levés) avec une phrase pour l'écran.
 */
export function planifierNouvelle(
  entrees: EntreesNouvelle,
  ctx: ContexteNouvelle,
  options: { readonly lancer?: boolean } = {},
): Plan {
  const theme = THEME_PAR_ID.get(entrees.theme);
  if (!theme) return { ok: false, message: "Choisissez un thème." };
  if (theme.id === THEME_JOURNEE_IA) {
    return { ok: false, message: "La campagne Journée IA se prépare avec sa liste de titres." };
  }
  const guides = entrees.familles.includes("guides");
  const villesCochees = entrees.familles.includes("villes");
  const n = entrees.nombre;
  const alertes: string[] = [];

  const disponibles = villesCochees ? choisirVilles(ctx.villes, entrees.region) : [];
  if (villesCochees && disponibles.length === 0) {
    return { ok: false, message: "Aucune ville disponible dans cette région." };
  }
  // « Un article par ville, jamais deux fois » : seules les villes sans article comptent.
  const libres = disponibles.filter((v) => v.articles === 0).length;
  const regionTxt = entrees.region === null ? "" : " dans cette région";
  // Plus aucune ville libre : avec Guides cochée aussi, la campagne est proposée avec les guides seuls.
  const guidesSeuls = guides && villesCochees && libres === 0;
  const avecVilles = villesCochees && !guidesSeuls;
  if (guidesSeuls) {
    alertes.push(
      `Toutes les villes${entrees.region === null ? "" : " de cette région"} ont déjà un article : la campagne ne contiendra que des guides.`,
    );
  }
  if (avecVilles && libres === 0) {
    return {
      ok: false,
      message: `Toutes les villes${regionTxt} ont déjà un article : un article par ville, jamais deux fois. Choisissez une autre région ou décochez Villes.`,
    };
  }
  if (guides && avecVilles && n < 2) {
    return { ok: false, message: "Pour deux familles, il faut au moins 2 articles." };
  }
  if (!guides && avecVilles && n > libres) {
    return {
      ok: false,
      message: `Seulement ${libres} ville${libres > 1 ? "s" : ""} sans article${regionTxt} : un article par ville, jamais deux fois. Le maximum possible est ${libres} article${libres > 1 ? "s" : ""} ; baissez le nombre ou cochez aussi Guides.`,
    };
  }
  if (guides && avecVilles && Math.max(1, Math.round(n * PART_VILLES)) > libres) {
    const max = nombreMaxAvecGuides(libres);
    return {
      ok: false,
      message: `Seulement ${libres} ville${libres > 1 ? "s" : ""} sans article${regionTxt} : un article par ville, jamais deux fois. Le maximum possible avec Guides et Villes est ${max} article${max > 1 ? "s" : ""} ; baissez le nombre.`,
    };
  }

  const nVille = !avecVilles ? 0 : guides ? Math.max(1, Math.round(n * PART_VILLES)) : n;
  const nGuide = n - nVille;

  // Rythme réel : jamais au-dessus de ce qui reste du plafond commun, au moins 1.
  const reste = ctx.plafondGenerationJour - ctx.dejaUtiliseJour;
  if (options.lancer && reste < 1) {
    return {
      ok: false,
      message: messagePlafondEpuise(ctx.plafondGenerationJour, ctx.dejaUtiliseJour),
    };
  }
  const rythmeReel = Math.max(1, Math.min(entrees.rythme, reste));

  // Sans article d'abord (tri de `choisirVilles`) : les `nVille` premières sont toutes sans article.
  const villesRetenues = disponibles.slice(0, nVille);
  const campagnes: CampagnePlanifiee[] = [];
  let dureeTotale: number;
  if (guides && avecVilles) {
    const rep = repartirRythme(rythmeReel);
    const g = construire(theme, "guides", nGuide, rep.guides, entrees.debut, []);
    const debutVilles = rep.suite ? ajouteJours(entrees.debut, g.dureeJours) : entrees.debut;
    const v = construire(
      theme,
      "villes",
      nVille,
      rep.villes,
      debutVilles,
      villesRetenues.map((x) => x.slug),
    );
    campagnes.push(g, v);
    dureeTotale = rep.suite ? g.dureeJours + v.dureeJours : Math.max(g.dureeJours, v.dureeJours);
  } else if (guides) {
    const g = construire(theme, "guides", n, rythmeReel, entrees.debut, []);
    campagnes.push(g);
    dureeTotale = g.dureeJours;
  } else {
    const v = construire(
      theme,
      "villes",
      n,
      rythmeReel,
      entrees.debut,
      villesRetenues.map((x) => x.slug),
    );
    campagnes.push(v);
    dureeTotale = v.dureeJours;
  }

  const coutMaxParContenuUsd = ctx.coutMaxParContenuUsd ?? COUT_MAX_PAR_CONTENU_USD;
  const coutMaxUsd = n * coutMaxParContenuUsd;
  const rythmeTotal = rythmeSimultaneDuPlan(campagnes);
  const avertissement = evaluerDepense({
    estimeUsd: coutAfficheUsd(n),
    maxUsd: coutMaxUsd,
    resteJourUsd: resteJourUsd(ctx),
    resteMoisUsd: ctx.resteMoisUsd ?? null,
    alerteReservation: alerteBudget(ctx, rythmeTotal),
  });
  if (reste < 1) {
    alertes.push(
      `Le plafond commun de ${ctx.plafondGenerationJour} par jour est déjà épuisé : le lancement serait refusé.`,
    );
  }
  // Lecture seule du plafond global (`daily_generation_cap`, déjà lu dans le contexte).
  if (entrees.rythme > ctx.plafondGenerationJour) {
    alertes.push(
      `Attention : ${entrees.rythme} par jour dépasse le plafond global de génération (${ctx.plafondGenerationJour} par jour, réglage daily_generation_cap) : la production sera bridée tant qu'il n'est pas relevé dans les réglages.`,
    );
  }
  if (rythmeReel < entrees.rythme) {
    alertes.push(
      `Rythme réduit à ${rythmeReel} par jour : le plafond commun est de ${ctx.plafondGenerationJour} par jour et ${ctx.dejaUtiliseJour} sont déjà utilisés par les autres campagnes.`,
    );
  }

  const morceaux: string[] = [];
  if (nGuide > 0) morceaux.push(`${nGuide} guide${nGuide > 1 ? "s" : ""}`);
  if (nVille > 0) morceaux.push(`${nVille} ville${nVille > 1 ? "s" : ""}`);
  const nbCamp = campagnes.length;
  const resume = `${n} article${n > 1 ? "s" : ""} · ${morceaux.join(" + ")} (${nbCamp} campagne${nbCamp > 1 ? "s" : ""})`;

  return {
    ok: true,
    campagnes,
    recap: {
      nombreTotal: n,
      resume,
      coutEstimeUsd: coutAfficheUsd(n),
      coutMaxUsd,
      coutMaxParContenuUsd,
      rythmeDemande: entrees.rythme,
      rythmeReel,
      dejaUtiliseJour: ctx.dejaUtiliseJour,
      plafondGenerationJour: ctx.plafondGenerationJour,
      debutJour: entrees.debut,
      finEstimeeJour: ajouteJours(entrees.debut, dureeTotale - 1),
      finAuPlusTot: rythmeReel < entrees.rythme,
      relectureObligatoire: ctx.relectureObligatoire,
      guidesSeuls,
      alertes,
      avertissement,
    },
  };
}
