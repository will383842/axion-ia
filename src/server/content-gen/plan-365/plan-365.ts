/**
 * Plan 365 — décision pure (docs/contenu/PROD-365-BRANCHEMENT.md § 4.2).
 *
 * PUR : aucun import Prisma, BullMQ, Next. Les entrées-sorties passent par `PortsPlan365`.
 * Éteint par défaut (`CONTENT_PLAN_365` valant exactement « true »), au plus CINQ sujets par
 * jour de Paris, jamais le même sujet deux fois, une place du plafond global du jour.
 */

import { dayKeyInParis } from "@/lib/calendar-grid";
import { detecterInterditsSurface } from "@/lib/contenu/interdits-publication";
import { FILE_RELECTURE_MAX } from "../chaine/journee";
import { levenshteinSimilarity } from "../quality/dedup-guard";
import { evaluerSujetCible } from "../sujet-cible";
import type { SujetPlan365 } from "./types";

export const INTERRUPTEUR_PLAN_365 = "CONTENT_PLAN_365";
export const PREFIXE_CLE_PLAN_365 = "plan365:v1:";
export const CLE_VERROU_JOUR_PLAN_365 = "plan365_dernier_jour";
/** Constante, pas un réglage : une cadence plus haute passe par une PR. */
export const SUJETS_PLAN_PAR_JOUR = 5;
export const FILE_RELECTURE_MAX_PLAN = FILE_RELECTURE_MAX;
export const PEREMPTION_TITRE_DATE_JOURS = 14;
export const ESSAIS_PAR_TICK_MAX = 3;

export function plan365Allume(env: Readonly<Record<string, string | undefined>>): boolean {
  return env[INTERRUPTEUR_PLAN_365] === "true";
}

export function cleIdempotencePlan365(id: string): string {
  return `${PREFIXE_CLE_PLAN_365}${id}`;
}

export function jourParis(maintenant: Date): string {
  return dayKeyInParis(maintenant);
}

/**
 * Minuit (heure de Paris) du jour civil de `maintenant`, en instant UTC. Écrit ici plutôt
 * qu'importé du domaine Qualiopi (cloisonnement). À minuit UTC, Paris affiche 01:00 (hiver)
 * ou 02:00 (été) : c'est le décalage ; le changement d'heure a lieu la nuit à 2-3 h.
 */
export function debutJourParis(maintenant: Date): Date {
  const minuitUtc = new Date(`${jourParis(maintenant)}T00:00:00.000Z`);
  const [h, m] = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(minuitUtc)
    .split(":")
    .map(Number);
  return new Date(minuitUtc.getTime() - ((h ?? 0) * 60 + (m ?? 0)) * 60_000);
}

function ecartEnJours(depuis: string, jusqua: string): number {
  return Math.round(
    (Date.parse(`${jusqua}T00:00:00Z`) - Date.parse(`${depuis}T00:00:00Z`)) / 86_400_000,
  );
}

export function sujetsDus(
  plan: ReadonlyArray<SujetPlan365>,
  aujourdhui: string,
  dejaEnfiles: ReadonlySet<string>,
): ReadonlyArray<SujetPlan365> {
  return plan
    .filter((s) => s.jourCible <= aujourdhui && !dejaEnfiles.has(s.id))
    .filter(
      (s) => !(s.titreDate && ecartEnJours(s.jourCible, aujourdhui) > PEREMPTION_TITRE_DATE_JOURS),
    )
    .slice()
    .sort((a, b) => (a.jourCible === b.jourCible ? a.n - b.n : a.jourCible < b.jourCible ? -1 : 1));
}

export type RefusPreControle =
  | { readonly code: "regle_de_marque"; readonly detail: string }
  | { readonly code: "interdit_publication"; readonly detail: string }
  | { readonly code: "doublon_publie"; readonly detail: string };

function normaliserTexte(t: string): string {
  return t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function preControleSujet(
  s: SujetPlan365,
  publies: ReadonlyArray<{ readonly titre: string; readonly slug: string }>,
  opts: { readonly financementPublicAutorise: boolean },
): RefusPreControle | null {
  // 1. Règles de marque. `sans_lien_ia` est ignoré : filtre écrit pour le vivier automatique
  //    de mots-clés, pas pour un plan choisi (mesuré, plan § 7.2). Les autres raisons bloquent.
  for (const [champ, valeur] of [
    ["question", s.question],
    ["motCle", s.motCle],
  ] as const) {
    const v = evaluerSujetCible(valeur);
    if (!v.accepte && v.raison !== "sans_lien_ia") {
      return { code: "regle_de_marque", detail: `${champ}: ${v.raison}` };
    }
  }
  // 2. Motifs interdits de publication.
  const interdits = detecterInterditsSurface(
    { question: s.question, motCle: s.motCle },
    { actualite: false, financementPublicAutorise: opts.financementPublicAutorise },
  );
  if (interdits.length > 0) {
    const i = interdits[0]!;
    return { code: "interdit_publication", detail: `${i.champ}: ${i.code}` };
  }
  // 3. Doublon avec un article publié.
  const motCleNorm = normaliserTexte(s.motCle);
  for (const p of publies) {
    if (levenshteinSimilarity(s.question, p.titre) >= 0.85) {
      return { code: "doublon_publie", detail: `titre proche de « ${p.slug} »` };
    }
    if (motCleNorm.length > 0 && ` ${normaliserTexte(p.slug)} `.includes(` ${motCleNorm} `)) {
      return { code: "doublon_publie", detail: `mot-clé contenu dans « ${p.slug} »` };
    }
  }
  return null;
}

export function chargeUtilePlan365(s: SujetPlan365): {
  readonly contentType: "blog_from_title";
  readonly targetSearchIntent: "informational" | "commercial_investigation";
  readonly targetAudienceSize: "PME" | "TPE";
  readonly inputPayload: {
    readonly title: string;
    readonly primaryKeyword: string;
    readonly allowKeywordIntent: false;
    readonly plan365: {
      readonly id: string;
      readonly n: number;
      readonly jourCible: string;
      readonly motCle: string;
      readonly cta: string;
      readonly modele: string;
    };
  };
} {
  return {
    contentType: "blog_from_title",
    targetSearchIntent:
      s.intention === "information" ? "informational" : "commercial_investigation",
    targetAudienceSize: s.cible,
    inputPayload: {
      title: s.question,
      primaryKeyword: s.question, // contrat de blog_from_title : titre imposé
      allowKeywordIntent: false,
      plan365: {
        id: s.id,
        n: s.n,
        jourCible: s.jourCible,
        motCle: s.motCle,
        cta: s.cta,
        modele: s.modele,
      },
    },
  };
}

export interface PortsPlan365 {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly maintenant: () => Date;
  readonly compterEnAttenteRelecture: () => Promise<number>;
  readonly compterPlanCreesDepuis: (debut: Date) => Promise<number>;
  readonly identifiantsDejaEnfiles: () => Promise<ReadonlySet<string>>;
  /** Prend UNE des places du jour (compteur atomique, au plus `maxParJour`). */
  readonly prendreVerrouJour: (jour: string, maxParJour: number) => Promise<boolean>;
  readonly articlesPublies: () => Promise<ReadonlyArray<{ titre: string; slug: string }>>;
  readonly ecarter: (s: SujetPlan365, refus: RefusPreControle) => Promise<void>;
  readonly enfiler: (s: SujetPlan365) => Promise<"enfile" | "deja_present">;
  readonly journal: (evenement: string, detail: Record<string, unknown>) => void;
}

export type IssueTickPlan365 =
  | "eteint"
  | "pas_de_place"
  | "file_relecture_pleine"
  | "deja_fait_aujourdhui"
  | "verrou_perdu"
  | "rien_a_faire"
  | "enfile"
  | "tous_ecartes";

export async function tickPlan365(
  ports: PortsPlan365,
  plan: ReadonlyArray<SujetPlan365>,
  placesDuJour: number,
): Promise<{
  readonly issue: IssueTickPlan365;
  readonly placesConsommees: 0 | 1;
  readonly id?: string;
}> {
  if (!plan365Allume(ports.env)) return { issue: "eteint", placesConsommees: 0 };
  if (!(placesDuJour >= 1)) return { issue: "pas_de_place", placesConsommees: 0 };

  if ((await ports.compterEnAttenteRelecture()) >= FILE_RELECTURE_MAX_PLAN) {
    return { issue: "file_relecture_pleine", placesConsommees: 0 };
  }
  const maintenant = ports.maintenant();
  if ((await ports.compterPlanCreesDepuis(debutJourParis(maintenant))) >= SUJETS_PLAN_PAR_JOUR) {
    return { issue: "deja_fait_aujourdhui", placesConsommees: 0 };
  }
  const dus = sujetsDus(plan, jourParis(maintenant), await ports.identifiantsDejaEnfiles());
  if (dus.length === 0) return { issue: "rien_a_faire", placesConsommees: 0 };

  // Lecture fermée AVANT le verrou : une erreur passagère ici fait lever le tick sans
  // avoir pris le jour (D2), rien n'est enfilé.
  const publies = await ports.articlesPublies();

  if (!(await ports.prendreVerrouJour(jourParis(maintenant), SUJETS_PLAN_PAR_JOUR))) {
    return { issue: "verrou_perdu", placesConsommees: 0 };
  }

  for (const s of dus.slice(0, ESSAIS_PAR_TICK_MAX)) {
    const refus = preControleSujet(s, publies, { financementPublicAutorise: false });
    if (refus) {
      await ports.ecarter(s, refus);
      ports.journal("plan365_ecarte", { id: s.id, code: refus.code, detail: refus.detail });
      continue;
    }
    const r = await ports.enfiler(s);
    if (r === "deja_present") return { issue: "rien_a_faire", placesConsommees: 0 };
    return { issue: "enfile", placesConsommees: 1, id: s.id };
  }
  return { issue: "tous_ecartes", placesConsommees: 0 };
}
