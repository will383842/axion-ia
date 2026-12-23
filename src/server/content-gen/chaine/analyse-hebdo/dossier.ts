/**
 * Dossier hebdomadaire de la chaîne éditoriale (C15, conception § 7.3). Module PUR.
 *
 * Règle d'or de la console (§ 10) : un chiffre vient d'une ligne réelle ; une mesure absente ou
 * sous les planchers statistiques de `PLAN.md` § 4.2 reste `null` et le dossier porte
 * `donneesInsuffisantes: true`. Aucune conclusion n'en est tirée.
 *
 * Ce que le dossier ne sait pas mesurer est dit, jamais inventé : les tables actuelles ne portent
 * pas de « nombre de tentatives par rôle », donc aucun taux de réussite PAR RÔLE n'est fabriqué.
 * Le rôle est décrit par ses refus et sa dépense, et le taux de réussite global porte sur les
 * contenus aboutis (publiés) et abandonnés.
 */

import { PLANCHER_ATTRIBUTION } from "../../suivi/resultat";
import { cleSemaine, finSemaine } from "./semaine";

export type StatutJob = "publie" | "abandonne" | "autre";

export interface RefusSemaine {
  readonly role: string;
  readonly code: string;
}

export interface CoutSemaine {
  readonly jobId: string | null;
  readonly role: string | null;
  readonly costUsd: number;
  readonly statutJob: StatutJob | null;
}

export interface ResultatSemaine {
  readonly echeance: string;
  readonly affichages: number | null;
  readonly clics: number | null;
  readonly position: number | null;
  /** `details.donneesInsuffisantes` écrit par C12 ; une mesure sous plancher n'est pas exploitée. */
  readonly donneesInsuffisantes: boolean;
}

export interface GabaritCandidat {
  readonly slug: string;
  readonly contentType: string;
  readonly systemPrompt: string;
}

export interface EntreesDossier {
  readonly semaine: Date;
  readonly besoins: Readonly<Record<string, number>>;
  readonly briefs: Readonly<Record<string, number>>;
  readonly refus: ReadonlyArray<RefusSemaine>;
  readonly couts: ReadonlyArray<CoutSemaine>;
  readonly resultats: ReadonlyArray<ResultatSemaine>;
  readonly gabarits: ReadonlyArray<GabaritCandidat>;
}

export interface CompteParCle {
  readonly cle: string;
  readonly nombre: number;
}

export interface VuePublications {
  readonly contenusPublies: number;
  readonly contenusAbandonnes: number;
  /** Publiés / (publiés + abandonnés) ; `null` sans dénominateur, jamais 0. */
  readonly tauxReussite: number | null;
}

export interface VueCouts {
  readonly totalUsd: number;
  readonly parRole: ReadonlyArray<{ readonly role: string; readonly usd: number }>;
  readonly parContenuPublieUsd: number | null;
  readonly parContenuAbandonneUsd: number | null;
}

/**
 * Vue par rôle. Les tables actuelles ne journalisent pas les TENTATIVES par rôle : le taux de
 * réussite par rôle reste donc `null` (jamais un chiffre fabriqué). Le refus et la dépense, eux,
 * sont mesurés.
 */
export interface VueRole {
  readonly role: string;
  readonly refus: number;
  readonly coutUsd: number;
  readonly tentatives: number | null;
  readonly tauxReussite: number | null;
  readonly nonMesure?: string;
}

export interface VueResultats {
  readonly mesures: number;
  readonly contenusMatures: number;
  readonly affichages: number | null;
  readonly clics: number | null;
  /** Moyenne SIMPLE par contenu mesuré (pas pondérée par les impressions) ; `null` sinon. */
  readonly positionMoyenne: number | null;
  readonly donneesInsuffisantes: boolean;
  readonly plancher: number;
  /** Pourquoi une valeur est `null` / non exploitable ; absent si les mesures suffisent. */
  readonly nonMesure?: string;
}

export interface DossierSemaine {
  readonly semaine: string;
  readonly besoins: Readonly<Record<string, number>>;
  readonly briefs: Readonly<Record<string, number>>;
  readonly refus: {
    readonly total: number;
    readonly parRole: ReadonlyArray<CompteParCle>;
    readonly parCode: ReadonlyArray<CompteParCle>;
  };
  readonly couts: VueCouts;
  readonly roles: ReadonlyArray<VueRole>;
  readonly publications: VuePublications;
  readonly resultats: VueResultats;
  readonly gabarits: ReadonlyArray<GabaritCandidat>;
  /** Constats déterministes : ralentissement et limites de lecture. */
  readonly alertes: ReadonlyArray<string>;
}

const SANS_ROLE = "(sans rôle)";
const ECHEANCES_MURES = new Set(["j28", "j90"]);

function classer(
  valeurs: ReadonlyArray<{ readonly role?: string; readonly code?: string }>,
  cle: (v: { readonly role?: string; readonly code?: string }) => string | undefined,
): CompteParCle[] {
  const m = new Map<string, number>();
  for (const v of valeurs) {
    const k = cle(v);
    if (k === undefined) continue;
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([k, nombre]) => ({ cle: k, nombre }));
}

function coutValide(usd: number): number {
  return Number.isFinite(usd) && usd > 0 ? usd : 0;
}

function vueCouts(couts: ReadonlyArray<CoutSemaine>): VueCouts {
  const parRole = new Map<string, number>();
  const jobsPublies = new Set<string>();
  const jobsAbandonnes = new Set<string>();
  let total = 0;
  let usdPublies = 0;
  let usdAbandonnes = 0;
  for (const c of couts) {
    const usd = coutValide(c.costUsd);
    total += usd;
    parRole.set(c.role ?? SANS_ROLE, (parRole.get(c.role ?? SANS_ROLE) ?? 0) + usd);
    if (c.jobId && c.statutJob === "publie") {
      jobsPublies.add(c.jobId);
      usdPublies += usd;
    }
    if (c.jobId && c.statutJob === "abandonne") {
      jobsAbandonnes.add(c.jobId);
      usdAbandonnes += usd;
    }
  }
  return {
    totalUsd: total,
    parRole: [...parRole.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([role, usd]) => ({ role, usd })),
    parContenuPublieUsd: jobsPublies.size === 0 ? null : usdPublies / jobsPublies.size,
    parContenuAbandonneUsd: jobsAbandonnes.size === 0 ? null : usdAbandonnes / jobsAbandonnes.size,
  };
}

function vueRoles(
  refus: ReadonlyArray<RefusSemaine>,
  couts: ReadonlyArray<CoutSemaine>,
): ReadonlyArray<VueRole> {
  const roles = new Set<string>();
  for (const r of refus) roles.add(r.role);
  for (const c of couts) roles.add(c.role ?? SANS_ROLE);
  return [...roles]
    .sort((a, b) => a.localeCompare(b))
    .map((role) => ({
      role,
      refus: refus.filter((r) => r.role === role).length,
      coutUsd: couts
        .filter((c) => (c.role ?? SANS_ROLE) === role)
        .reduce((s, c) => s + coutValide(c.costUsd), 0),
      tentatives: null,
      tauxReussite: null,
      nonMesure: "les tentatives par rôle ne sont pas encore journalisées",
    }));
}

function vueResultats(resultats: ReadonlyArray<ResultatSemaine>): VueResultats {
  const matures = resultats.filter((r) => ECHEANCES_MURES.has(r.echeance));
  if (matures.length === 0) {
    return {
      mesures: 0,
      contenusMatures: 0,
      affichages: null,
      clics: null,
      positionMoyenne: null,
      donneesInsuffisantes: true,
      plancher: PLANCHER_ATTRIBUTION,
      nonMesure: "aucune mesure à J28 ou J90",
    };
  }
  const exploitables = matures.filter(
    (r) => !r.donneesInsuffisantes && r.affichages !== null && r.clics !== null,
  );
  if (exploitables.length === 0) {
    return {
      mesures: matures.length,
      contenusMatures: matures.length,
      affichages: null,
      clics: null,
      positionMoyenne: null,
      donneesInsuffisantes: true,
      plancher: PLANCHER_ATTRIBUTION,
      nonMesure: "mesures indisponibles ou sous les planchers",
    };
  }
  const affichages = exploitables.reduce((s, r) => s + (r.affichages ?? 0), 0);
  const clics = exploitables.reduce((s, r) => s + (r.clics ?? 0), 0);
  const positions = exploitables.flatMap((r) => (r.position === null ? [] : [r.position]));
  const positionMoyenne =
    positions.length === 0 ? null : positions.reduce((s, p) => s + p, 0) / positions.length;
  const donneesInsuffisantes = affichages < PLANCHER_ATTRIBUTION;
  return {
    mesures: matures.length,
    contenusMatures: matures.length,
    affichages,
    clics,
    positionMoyenne,
    donneesInsuffisantes,
    plancher: PLANCHER_ATTRIBUTION,
    ...(donneesInsuffisantes
      ? { nonMesure: `moins de ${PLANCHER_ATTRIBUTION} impressions : aucune conclusion` }
      : {}),
  };
}

export function construireDossier(e: EntreesDossier): DossierSemaine {
  const couts = vueCouts(e.couts);
  const resultats = vueResultats(e.resultats);
  const contenusPublies = new Set(
    e.couts.filter((c) => c.jobId && c.statutJob === "publie").map((c) => c.jobId as string),
  ).size;
  const contenusAbandonnes = new Set(
    e.couts.filter((c) => c.jobId && c.statutJob === "abandonne").map((c) => c.jobId as string),
  ).size;
  const lances = contenusPublies + contenusAbandonnes;
  const tauxReussite = lances === 0 ? null : contenusPublies / lances;

  const alertes: string[] = [];
  if (tauxReussite !== null && tauxReussite < 0.25) {
    alertes.push(
      "Taux de réussite sous 25 % : ralentir la chaîne plutôt que continuer à dépenser.",
    );
  }
  if (resultats.donneesInsuffisantes) {
    alertes.push("Résultats insuffisants : aucune conclusion ne doit être tirée des mesures.");
  }
  if (e.refus.length === 0) {
    alertes.push("Aucun refus enregistré sur la semaine : la chaîne n'a peut-être pas tourné.");
  }

  return {
    semaine: cleSemaine(e.semaine),
    besoins: { ...e.besoins },
    briefs: { ...e.briefs },
    refus: {
      total: e.refus.length,
      parRole: classer(e.refus, (r) => r.role),
      parCode: classer(e.refus, (r) => r.code),
    },
    couts,
    roles: vueRoles(e.refus, e.couts),
    publications: { contenusPublies, contenusAbandonnes, tauxReussite },
    resultats,
    gabarits: [...e.gabarits],
    alertes,
  };
}

/** Bornes de la semaine, utiles aux lectures Prisma de la tâche. */
export function bornesSemaine(lundi: Date): { readonly debut: Date; readonly finExclue: Date } {
  return { debut: lundi, finExclue: finSemaine(lundi) };
}
