/**
 * P-obs-6 : relevé horaire Cloudflare conservé, comparaison à 7 jours (même heure, même jour de la
 * semaine), alertes et tâche du worker.
 *
 * - ÉTEINT par défaut (`EXPLORATION_HORAIRE_ENABLED`) : éteinte, la tâche ne lit ni base ni réseau.
 * - Stockage SANS migration : une clé `ContentGenConfig`, bornée à un peu plus de huit jours et aux
 *   seuls hôtes du site. Des agrégats seulement.
 * - Une valeur absente reste absente (`null`, « indisponible » à l'écran), jamais zéro.
 */
import type { Prisma, PrismaClient } from "../../../../prisma/generated/client";
import type { Alerte } from "../alertes/detecteurs";
import { HOTE_PAR_DEFAUT } from "../sondes/http";
import {
  collecterAnalytiqueHoraire,
  type CollecteHoraire,
  type LigneHoraire,
} from "./analytics-horaire";

export const CLE_HORAIRE = "seo:horaire";

const HEURE_MS = 3_600_000;
/** Huit jours et demi : la référence à 7 jours reste disponible pour toute la dernière journée. */
const CONSERVATION_H = 204;
const HOTES_MAX = 10;
/** Heures relues à chaque passage (Cloudflare complète parfois une heure avec retard). */
const HEURES_PAR_PASSAGE = 3;

/** Heures regardées par les alertes (elles passent toutes les 6 h). */
const FENETRE_ALERTES_H = 8;
/** Aucune lecture réussie depuis ce délai : la collecte est arrêtée. */
const PANNE_ALERTE_H = 6;
/** Seuils des alertes : un volume minimal ET un écart net avec la même heure 7 jours plus tôt. */
const PLANCHER_5XX = 20;
const PLANCHER_404 = 50;
const FACTEUR_HAUSSE = 3;
const PLANCHER_REQUETES_HIT = 200;
const CHUTE_HIT = 0.2;

export interface DocHoraire {
  readonly version: 1;
  /** Début d'heure (ISO UTC) → une ligne par hôte. Heure lue sans trafic : liste vide. */
  readonly heures: Readonly<Record<string, readonly LigneHoraire[]>>;
  /** Heures écartées parce que la réponse était tronquée. */
  readonly incompletes: readonly string[];
  readonly premierEssaiLe: string;
  readonly dernierEssaiLe: string;
  readonly dernierSuccesLe: string | null;
  /** Raison du dernier échec ; `null` si le dernier passage a tout lu. */
  readonly raison: string | null;
}

const hoteDuSite = (hote: string): boolean =>
  /^[a-z0-9.-]{1,100}$/.test(hote) &&
  (hote === HOTE_PAR_DEFAUT || hote.endsWith(`.${HOTE_PAR_DEFAUT}`));

export function lireDocHoraire(brut: unknown): DocHoraire | null {
  if (typeof brut !== "object" || brut === null) return null;
  const v = brut as Partial<DocHoraire>;
  if (v.version !== 1 || typeof v.heures !== "object" || v.heures === null) return null;
  if (typeof v.premierEssaiLe !== "string" || typeof v.dernierEssaiLe !== "string") return null;
  return {
    version: 1,
    heures: v.heures,
    incompletes: Array.isArray(v.incompletes) ? v.incompletes : [],
    premierEssaiLe: v.premierEssaiLe,
    dernierEssaiLe: v.dernierEssaiLe,
    dernierSuccesLe: typeof v.dernierSuccesLe === "string" ? v.dernierSuccesLe : null,
    raison: typeof v.raison === "string" ? v.raison : null,
  };
}

/** Ajoute un passage au relevé. Un passage en échec n'efface rien. */
export function fusionner(
  avant: DocHoraire | null,
  collecte: CollecteHoraire,
  maintenant: Date,
): DocHoraire {
  const iso = maintenant.toISOString();
  const limite = maintenant.getTime() - CONSERVATION_H * HEURE_MS;
  const recente = (h: string): boolean => Date.parse(h) >= limite;
  const heures: Record<string, readonly LigneHoraire[]> = Object.fromEntries(
    Object.entries(avant?.heures ?? {}).filter(([h]) => recente(h)),
  );
  const incompletes = new Set((avant?.incompletes ?? []).filter(recente));
  const base = {
    version: 1 as const,
    premierEssaiLe: avant?.premierEssaiLe ?? iso,
    dernierEssaiLe: iso,
  };
  if (collecte.statut !== "ok") {
    return {
      ...base,
      heures,
      incompletes: [...incompletes],
      dernierSuccesLe: avant?.dernierSuccesLe ?? null,
      raison: collecte.raison,
    };
  }
  for (const h of collecte.heuresIncompletes) {
    delete heures[h];
    incompletes.add(h);
  }
  const lues = new Set(collecte.heuresLues);
  for (const h of collecte.heuresLues) {
    heures[h] = collecte.lignes
      .filter((l) => l.heure === h && hoteDuSite(l.hote))
      .sort((a, b) => b.requetes - a.requetes)
      .slice(0, HOTES_MAX);
  }
  return {
    ...base,
    heures,
    incompletes: [...incompletes].filter((h) => !lues.has(h)).sort(),
    dernierSuccesLe: iso,
    raison: collecte.heuresEnEchec.length > 0 ? "Certaines heures n'ont pas pu être lues." : null,
  };
}

export interface ComparaisonHote {
  readonly heure: string;
  readonly hote: string;
  readonly actuel: LigneHoraire;
  /** Même hôte, même heure, 7 jours plus tôt ; `null` = indisponible. */
  readonly reference: LigneHoraire | null;
}

const septJoursAvant = (heure: string): string =>
  new Date(Date.parse(heure) - 7 * 24 * HEURE_MS).toISOString().replace(".000Z", "Z");

export function comparerA7Jours(doc: DocHoraire, heure: string): ComparaisonHote[] {
  const reference = doc.heures[septJoursAvant(heure)];
  return (doc.heures[heure] ?? []).map((actuel) => ({
    heure,
    hote: actuel.hote,
    actuel,
    reference: reference?.find((l) => l.hote === actuel.hote) ?? null,
  }));
}

const heureLisible = (iso: string): string =>
  new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));

const pct = (n: number): string => `${Math.round(n * 100)} %`;

interface Critere {
  readonly nature: "5xx" | "404" | "hit";
  /** `null` = pas d'alerte ; sinon plus grand = plus sérieux. */
  readonly ecart: (actuel: LigneHoraire, reference: LigneHoraire) => number | null;
  readonly alerte: (c: ComparaisonHote, reference: LigneHoraire) => Omit<Alerte, "cle">;
}

const hausse = (actuel: number, reference: number, plancher: number): number | null =>
  actuel >= plancher && actuel >= FACTEUR_HAUSSE * Math.max(1, reference)
    ? actuel - reference
    : null;

const CRITERES: readonly Critere[] = [
  {
    nature: "5xx",
    ecart: (a, r) => hausse(a.erreurs5xx, r.erreurs5xx, PLANCHER_5XX),
    alerte: (c, r) => ({
      titre: `Erreurs serveur en hausse sur ${c.hote}`,
      quoi: `${c.actuel.erreurs5xx} réponses 5xx dans l'heure du ${heureLisible(c.heure)}, contre ${r.erreurs5xx} à la même heure 7 jours plus tôt (estimations).`,
      action: "Vérifier l'état du site et la dernière mise en ligne.",
      grave: true,
    }),
  },
  {
    nature: "404",
    ecart: (a, r) => hausse(a.erreurs404, r.erreurs404, PLANCHER_404),
    alerte: (c, r) => ({
      titre: `Pages introuvables en hausse sur ${c.hote}`,
      quoi: `${c.actuel.erreurs404} réponses 404 dans l'heure du ${heureLisible(c.heure)}, contre ${r.erreurs404} à la même heure 7 jours plus tôt (estimations).`,
      action: "Chercher des liens cassés ou des adresses retirées sans redirection.",
    }),
  },
  {
    nature: "hit",
    ecart: (a, r) => {
      if (a.tauxHit === null || r.tauxHit === null) return null;
      if (Math.min(a.requetes, r.requetes) < PLANCHER_REQUETES_HIT) return null;
      const chute = r.tauxHit - a.tauxHit;
      return chute >= CHUTE_HIT ? chute : null;
    },
    alerte: (c, r) => ({
      titre: `Le cache Cloudflare sert moins de pages sur ${c.hote}`,
      quoi: `Taux de HIT de ${pct(c.actuel.tauxHit ?? 0)} dans l'heure du ${heureLisible(c.heure)}, contre ${pct(r.tauxHit ?? 0)} à la même heure 7 jours plus tôt.`,
      action: "Vérifier les purges récentes et les règles de cache Cloudflare.",
    }),
  },
];

export function alertesHoraire(doc: DocHoraire | null, maintenant: Date): Alerte[] {
  if (!doc) return [];
  const t = maintenant.getTime();
  const recentes = (h: string): boolean => t - Date.parse(h) <= FENETRE_ALERTES_H * HEURE_MS;
  // Une alerte par hôte et par nature (clé stable) : l'heure la plus marquante de la fenêtre.
  const pires = new Map<string, { ecart: number; alerte: Alerte }>();
  const comparaisons = Object.keys(doc.heures)
    .filter(recentes)
    .sort()
    .flatMap((h) => comparerA7Jours(doc, h));
  for (const critere of CRITERES) {
    for (const c of comparaisons) {
      if (!c.reference) continue;
      const ecart = critere.ecart(c.actuel, c.reference);
      if (ecart === null) continue;
      const cle = `horaire-${critere.nature}:${c.hote}`;
      if ((pires.get(cle)?.ecart ?? -1) >= ecart) continue;
      pires.set(cle, { ecart, alerte: { cle, ...critere.alerte(c, c.reference) } });
    }
  }
  const alertes = [...pires.values()].map((p) => p.alerte);
  const tronquees = doc.incompletes.filter(recentes).length;
  if (tronquees > 0) {
    alertes.push({
      cle: "horaire-incomplets",
      titre: "Relevé horaire Cloudflare incomplet",
      quoi: `${tronquees} heure(s) écartée(s) : la réponse de Cloudflare dépassait la limite de lignes.`,
      action: "Découper la lecture horaire (requête par hôte) avant de se fier aux totaux.",
    });
  }
  if (t - Date.parse(doc.dernierSuccesLe ?? doc.premierEssaiLe) > PANNE_ALERTE_H * HEURE_MS) {
    alertes.push({
      cle: "horaire-arretee",
      titre: "Relevé horaire Cloudflare arrêté",
      quoi: `Aucune lecture réussie depuis plus de ${PANNE_ALERTE_H} h.${doc.raison ? ` Dernier motif : ${doc.raison}` : ""}`,
      action: "Vérifier le jeton de lecture Cloudflare et le journal du worker.",
    });
  }
  return alertes;
}

export interface DepsTacheHoraire {
  readonly prisma: { readonly contentGenConfig: PrismaClient["contentGenConfig"] };
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly maintenant?: () => Date;
  readonly collecter?: typeof collecterAnalytiqueHoraire;
}

export type IssueHoraire =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly heuresLues: number;
      readonly heuresEnEchec: number;
      readonly incomplets: number;
      readonly raison: string | null;
    };

export async function tacheAnalytiqueHoraire(deps: DepsTacheHoraire): Promise<IssueHoraire> {
  const env = deps.env ?? process.env;
  if (env["EXPLORATION_HORAIRE_ENABLED"] !== "true") {
    return { issue: "saute", motif: "horaire_eteint" };
  }
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const ligne = await deps.prisma.contentGenConfig.findUnique({ where: { key: CLE_HORAIRE } });
  const avant = lireDocHoraire(ligne?.value ?? null);
  // Un document présent mais illisible n'est jamais écrasé.
  if (ligne && !avant) return { issue: "saute", motif: "releve_illisible" };
  const collecte = await (deps.collecter ?? collecterAnalytiqueHoraire)({
    env,
    maintenant: () => maintenant,
    heures: HEURES_PAR_PASSAGE,
  });
  if (collecte.statut === "inactif") return { issue: "saute", motif: "horaire_non_configure" };
  const doc = fusionner(avant, collecte, maintenant);
  const value = JSON.parse(JSON.stringify(doc)) as Prisma.InputJsonValue;
  await deps.prisma.contentGenConfig.upsert({
    where: { key: CLE_HORAIRE },
    create: {
      key: CLE_HORAIRE,
      value,
      description: "Relevé horaire Cloudflare (P-obs-6), agrégats par heure et par hôte",
    },
    update: { value },
  });
  const ok = collecte.statut === "ok";
  return {
    issue: "fait",
    heuresLues: ok ? collecte.heuresLues.length : 0,
    heuresEnEchec: ok ? collecte.heuresEnEchec.length : HEURES_PAR_PASSAGE,
    incomplets: ok ? collecte.incomplets : 0,
    raison: doc.raison,
  };
}
