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
import { buildWeightedSequence } from "@/server/content-gen/scheduler/type-sequence";
import {
  ajouteJours,
  aujourdhuiParis,
  debutSemaineLundi,
  ecartJours,
  minuitParisEnUtc,
} from "../dates-paris";
import type { CampaignWizardInput } from "@/server/actions/content-gen/campaign-wizard";

// ─── Bornes et défauts ───────────────────────────────────────────────────────

export const NOMBRE_DEFAUT = 20;
export const NOMBRE_MIN = 1;
export const NOMBRE_MAX = 60;
export const RYTHMES = [1, 2, 3] as const;
export type Rythme = (typeof RYTHMES)[number];
export const RYTHME_DEFAUT: Rythme = 1;
export const JOURS_MAX_AVANT_DEBUT = 365;
/** Réservation maximale par contenu (même valeur que `PLAFOND_COUT_CONTENU_USD` : 3 $). */
export const COUT_MAX_PAR_CONTENU_USD = 3;
/** Part des villes quand les deux familles sont cochées. */
export const PART_VILLES = 0.25;
/** Grenoble n'est jamais choisie automatiquement (règle de communication A1). */
export const VILLES_EXCLUES: ReadonlySet<string> = new Set(["grenoble"]);

// ─── Thèmes (liste fermée) ───────────────────────────────────────────────────

export type ServiceSector =
  "interventions_formations" | "audits" | "implementations" | "un_a_un" | "sites_web_augmentes";

type ChampsTheme = Pick<
  CampaignWizardInput,
  "serviceSector" | "targetSecteurWeights" | "audienceMix"
>;

interface Theme {
  readonly id: string;
  readonly groupe: "activite" | "secteur" | "public";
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
  ["eti", "ETI", { "ETI:entreprise_privee": 100 }, undefined],
  // Pas de type « fédération » dans les types d'organisation : association est le plus proche.
  ["associations", "Associations et fédérations", { "PME:association": 100 }, undefined],
  ["collectivites", "Collectivités", { "PME:collectivite": 100 }, { collectivites_public: 100 }],
];

export const THEMES: ReadonlyArray<Theme> = [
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
    rythme: z.union([z.literal(1), z.literal(2), z.literal(3)], {
      message: "Le rythme est de 1, 2 ou 3 par jour.",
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
  };
}

export type LectureEntrees =
  | { readonly ok: true; readonly entrees: EntreesNouvelle }
  | { readonly ok: false; readonly erreurs: ReadonlyArray<string> };

/**
 * Valide les 5 champs (chaînes de l'URL ou du formulaire). Une valeur forgée est REFUSÉE, jamais
 * corrigée en silence. Défauts : Guides, 20 articles, 1 par jour, lundi prochain ; le thème n'en a pas.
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
    familles: famillesBrutes.length === 0 ? ["guides"] : [...new Set(famillesBrutes)],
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
  if (erreurs.length > 0 && sansActus.familles.length === 0) sansActus.familles = ["guides"];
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
  /** Budget du jour en dollars ; `null` = inconnu. */
  readonly budgetJour: { readonly valeur: number | null; readonly brideur: string } | null;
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
  readonly rythmeDemande: Rythme;
  readonly rythmeReel: number;
  readonly dejaUtiliseJour: number;
  readonly plafondGenerationJour: number;
  readonly debutJour: string;
  /** Jour où la dernière production est attendue (début + durée). */
  readonly finEstimeeJour: string;
  /** Vrai si le rythme réel est inférieur au rythme demandé, ou si les villes sont parcourues une à une. */
  readonly finAuPlusTot: boolean;
  readonly relectureObligatoire: boolean;
  readonly alertes: ReadonlyArray<string>;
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
    .map(([type, nombre]) => ({ type, libelle: LIBELLE_TYPE[type] ?? type, nombre }))
    .sort((a, b) => b.nombre - a.nombre || a.type.localeCompare(b.type));
}

/** Villes retenues : région, sans Grenoble ; celles sans article d'abord, puis les plus peuplées. */
export function choisirVilles(
  villes: ReadonlyArray<VilleCandidate>,
  region: string | null,
): VilleCandidate[] {
  return villes
    .filter((v) => (region === null || v.region === region) && !VILLES_EXCLUES.has(v.slug))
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
  return { guides: 2, villes: 1, suite: false };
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

const USD = (v: number): string => `${Number.isInteger(v) ? v : v.toFixed(2).replace(".", ",")} $`;

/**
 * Plan complet : 1 ou 2 entrées pour `createCampaignFromWizard` et le récapitulatif.
 * Refus renvoyés (jamais levés) avec une phrase pour l'écran.
 */
export function planifierNouvelle(entrees: EntreesNouvelle, ctx: ContexteNouvelle): Plan {
  const theme = THEME_PAR_ID.get(entrees.theme);
  if (!theme) return { ok: false, message: "Choisissez un thème." };
  const guides = entrees.familles.includes("guides");
  const villesCochees = entrees.familles.includes("villes");
  const n = entrees.nombre;
  const alertes: string[] = [];

  const disponibles = villesCochees ? choisirVilles(ctx.villes, entrees.region) : [];
  if (villesCochees && disponibles.length === 0) {
    return { ok: false, message: "Aucune ville disponible dans cette région." };
  }
  if (guides && villesCochees && n < 2) {
    return { ok: false, message: "Pour deux familles, il faut au moins 2 articles." };
  }
  if (!guides && villesCochees && n > disponibles.length) {
    return {
      ok: false,
      message: `Seulement ${disponibles.length} ville${disponibles.length > 1 ? "s" : ""} disponible${disponibles.length > 1 ? "s" : ""} : un article par ville, jamais deux fois la même. Baissez le nombre ou cochez aussi Guides.`,
    };
  }

  const nVille = !villesCochees
    ? 0
    : guides
      ? Math.min(Math.max(1, Math.round(n * PART_VILLES)), disponibles.length)
      : n;
  const nGuide = n - nVille;
  if (guides && villesCochees && Math.max(1, Math.round(n * PART_VILLES)) > disponibles.length) {
    alertes.push(
      `Seulement ${disponibles.length} ville${disponibles.length > 1 ? "s" : ""} disponible${disponibles.length > 1 ? "s" : ""} : le surplus passe en Guides.`,
    );
  }

  // Rythme réel : jamais au-dessus de ce qui reste du plafond commun, au moins 1.
  const reste = ctx.plafondGenerationJour - ctx.dejaUtiliseJour;
  const rythmeReel = Math.max(1, Math.min(entrees.rythme, reste));

  const villesRetenues = disponibles.slice(0, nVille);
  const sansArticle = villesRetenues.filter((v) => v.articles === 0).length;
  if (villesCochees && sansArticle < villesRetenues.length) {
    alertes.push(
      `${villesRetenues.length - sansArticle} ville${villesRetenues.length - sansArticle > 1 ? "s" : ""} retenue${villesRetenues.length - sansArticle > 1 ? "s ont" : " a"} déjà un article : les villes sans article ne suffisent pas.`,
    );
  }

  const campagnes: CampagnePlanifiee[] = [];
  let dureeTotale: number;
  if (guides && villesCochees) {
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

  const coutMaxUsd = n * COUT_MAX_PAR_CONTENU_USD;
  if (
    ctx.budgetJour?.valeur != null &&
    rythmeReel * COUT_MAX_PAR_CONTENU_USD > ctx.budgetJour.valeur
  ) {
    alertes.push(
      `Budget du jour : ${rythmeReel} par jour réserve jusqu'à ${USD(rythmeReel * COUT_MAX_PAR_CONTENU_USD)}, au-dessus du budget de ${USD(ctx.budgetJour.valeur)} (fixé par ${ctx.budgetJour.brideur}). Les articles en trop sont reportés.`,
    );
  }
  if (rythmeReel < entrees.rythme) {
    alertes.push(
      `Rythme réduit à ${rythmeReel} par jour : le plafond commun est de ${ctx.plafondGenerationJour} par jour et ${ctx.dejaUtiliseJour} sont déjà utilisés par les autres campagnes.`,
    );
  }
  if (villesCochees) {
    alertes.push(
      "Les villes sont écrites l'une après l'autre : le rythme réel peut être plus lent.",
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
      rythmeDemande: entrees.rythme,
      rythmeReel,
      dejaUtiliseJour: ctx.dejaUtiliseJour,
      plafondGenerationJour: ctx.plafondGenerationJour,
      debutJour: entrees.debut,
      finEstimeeJour: ajouteJours(entrees.debut, dureeTotale),
      finAuPlusTot: rythmeReel < entrees.rythme || villesCochees,
      relectureObligatoire: ctx.relectureObligatoire,
      alertes,
    },
  };
}
