/**
 * R19 : relevé hebdomadaire de Microsoft Clarity. ÉTEINT sans `CLARITY_LECTURE_ENABLED="true"`
 * exact, muet sans `CLARITY_EXPORT_TOKEN` : dans les deux cas ni lecture, ni écriture, ni appel.
 * Instantané `seo:clarity` dans `contentGenConfig` (aucune migration). L'essai est noté AVANT
 * l'appel : un échec ou une reprise de la file ne rappelle pas l'API avant la semaine suivante.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import type { Alerte } from "../alertes/detecteurs";
import { alertesClarity } from "./alertes";
import {
  lireClarity,
  LISTE_MESURES,
  type EtatsMesures,
  type Env,
  type Fetcheur,
  type Mesure,
  type PageClarity,
} from "./releve";

export const CLE_INSTANTANE_CLARITY = "seo:clarity";
const JOUR_MS = 86_400_000;
/** Moins de six jours depuis le dernier essai : on ne rappelle pas. */
export const ECART_MIN_MS = 6 * JOUR_MS;
const SEMAINES_MAX = 104;
const PAGES_MAX = 100;
const AGE_ALERTE_MS = 8 * JOUR_MS;
export const PEREMPTION_CLARITY_JOURS = 15;

export function clarityActif(env: Env = process.env): boolean {
  return env["CLARITY_LECTURE_ENABLED"] === "true";
}

/** Total de la semaine par mesure ; `null` = mesure absente de la réponse, jamais un zéro. */
export type SemaineClarity = { readonly jour: string; readonly tronque: boolean } & Readonly<
  Record<Mesure, number | null>
>;

/** Dernier relevé dont les quatre mesures étaient là, gardé tant que les suivants ne le sont pas. */
export interface ReleveComplet {
  readonly calculeLe: string;
  readonly etats: EtatsMesures;
  readonly pages: ReadonlyArray<PageClarity>;
}

interface Instantane {
  essaiLe?: string;
  calculeLe?: string;
  tronque?: boolean;
  ecartees?: number;
  etats?: EtatsMesures;
  pages?: PageClarity[];
  historique?: SemaineClarity[];
  dernierComplet?: ReleveComplet | null;
}

type Base = Pick<PrismaClient, "contentGenConfig">;

export type IssueClarity =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly alertes: readonly Alerte[];
      /** Mesures que la réponse ne portait pas, ou lues en partie : à dire au journal. */
      readonly absentes: readonly Mesure[];
      readonly partielles: readonly Mesure[];
    };

const sansAbsente = (etats: EtatsMesures): boolean =>
  LISTE_MESURES.every((m) => etats[m] !== "absente");
/** États inconnus (rangement illisible) : rien n'est réputé lu. */
const RIEN_LU: EtatsMesures = {
  rage: "absente",
  morts: "absente",
  retours: "absente",
  erreurs: "absente",
};

/** Le relevé en place s'il est complet, sinon celui qu'il gardait déjà. */
function completAvant(avant: Instantane): ReleveComplet | null {
  const { calculeLe, etats, pages } = avant;
  return calculeLe && etats && sansAbsente(etats) && Array.isArray(pages)
    ? { calculeLe, etats, pages }
    : (avant.dernierComplet ?? null);
}

async function lireInstantane(prisma: Base): Promise<Instantane> {
  const ligne = await prisma.contentGenConfig.findUnique({
    where: { key: CLE_INSTANTANE_CLARITY },
  });
  const v = ligne?.value;
  return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Instantane) : {};
}

async function ecrire(prisma: Base, valeur: Instantane): Promise<void> {
  const value = JSON.parse(JSON.stringify(valeur)) as object;
  await prisma.contentGenConfig.upsert({
    where: { key: CLE_INSTANTANE_CLARITY },
    update: { value },
    create: {
      key: CLE_INSTANTANE_CLARITY,
      value,
      description: "Signaux de gêne par page publique, relevé Microsoft Clarity (R19)",
    },
  });
}

const evenements = (p: PageClarity): number =>
  LISTE_MESURES.reduce((t, m) => t + (p[m]?.evenements ?? 0), 0);

export async function tacheClarity(deps: {
  readonly prisma: Base;
  readonly maintenant?: Date;
  readonly env?: Env;
  readonly appel?: Fetcheur;
}): Promise<IssueClarity> {
  const env = deps.env ?? process.env;
  if (!clarityActif(env)) return { issue: "saute", motif: "clarity_eteint" };
  if (!env["CLARITY_EXPORT_TOKEN"]?.trim()) return { issue: "saute", motif: "jeton_absent" };
  const maintenant = deps.maintenant ?? new Date();
  const avant = await lireInstantane(deps.prisma);
  if (avant.essaiLe && maintenant.getTime() - Date.parse(avant.essaiLe) < ECART_MIN_MS) {
    return { issue: "saute", motif: "deja_passe_cette_semaine" };
  }
  const essaiLe = maintenant.toISOString();
  await ecrire(deps.prisma, { ...avant, essaiLe });
  const lu = await lireClarity(env, deps.appel);
  if (lu.statut !== "ok") return { issue: "saute", motif: lu.raison };

  const semaine: SemaineClarity = {
    jour: essaiLe.slice(0, 10),
    tronque: lu.tronque,
    ...(Object.fromEntries(
      LISTE_MESURES.map((m) => [
        m,
        lu.etats[m] === "absente"
          ? null
          : lu.pages.reduce((t, p) => t + (p[m]?.evenements ?? 0), 0),
      ]),
    ) as Record<Mesure, number | null>),
  };
  const historique = [
    ...(Array.isArray(avant.historique) ? avant.historique : []).filter(
      (s) => s.jour !== semaine.jour,
    ),
    semaine,
  ].slice(-SEMAINES_MAX);
  // Les pages en alerte d'abord : le plafond de stockage ne doit pas en faire disparaître.
  const enAlerte = (p: PageClarity): number => alertesClarity([p]).length;
  const pages = [...lu.pages]
    .filter((p) => evenements(p) > 0)
    .sort(
      (a, b) =>
        enAlerte(b) - enAlerte(a) ||
        evenements(b) - evenements(a) ||
        a.chemin.localeCompare(b.chemin),
    )
    .slice(0, PAGES_MAX);
  await ecrire(deps.prisma, {
    essaiLe,
    calculeLe: essaiLe,
    tronque: lu.tronque,
    ecartees: lu.ecartees,
    etats: lu.etats,
    pages,
    historique,
    dernierComplet: sansAbsente(lu.etats) ? null : completAvant(avant),
  });
  return {
    issue: "fait",
    alertes: alertesClarity(pages),
    absentes: LISTE_MESURES.filter((m) => lu.etats[m] === "absente"),
    partielles: LISTE_MESURES.filter((m) => lu.etats[m] === "partielle"),
  };
}

/** Alertes du dernier instantané. Éteint, absent, périmé ou illisible : aucune. */
export async function lireAlertesClarity(
  prisma: Base,
  maintenant: Date,
  env: Env = process.env,
): Promise<Alerte[]> {
  if (!clarityActif(env)) return [];
  try {
    const v = await lireInstantane(prisma);
    const age = maintenant.getTime() - Date.parse(v.calculeLe ?? "");
    if (!(age <= AGE_ALERTE_MS) || !Array.isArray(v.pages)) return [];
    return alertesClarity(v.pages);
  } catch {
    return [];
  }
}

export interface ClarityEcran {
  readonly calculeLe: string | null;
  readonly perime: boolean;
  readonly tronque: boolean;
  readonly ecartees: number;
  readonly etats: EtatsMesures;
  readonly pages: ReadonlyArray<PageClarity>;
  readonly historique: ReadonlyArray<SemaineClarity>;
  readonly dernierComplet: ReleveComplet | null;
}

/** Pages affichées à l'écran. */
export const PAGES_ECRAN = 15;

/** Lecture pour la console. `null` = illisible. */
export async function lireClarityEcran(
  prisma: Base,
  maintenant: Date,
): Promise<ClarityEcran | null> {
  try {
    const v = await lireInstantane(prisma);
    const calculeLe = v.calculeLe ?? null;
    return {
      calculeLe,
      perime:
        calculeLe !== null &&
        maintenant.getTime() - Date.parse(calculeLe) > PEREMPTION_CLARITY_JOURS * JOUR_MS,
      tronque: v.tronque === true,
      ecartees: typeof v.ecartees === "number" ? v.ecartees : 0,
      etats: v.etats ?? RIEN_LU,
      pages: Array.isArray(v.pages) ? v.pages.slice(0, PAGES_ECRAN) : [],
      historique: Array.isArray(v.historique) ? v.historique : [],
      dernierComplet: v.dernierComplet
        ? { ...v.dernierComplet, pages: v.dernierComplet.pages.slice(0, PAGES_ECRAN) }
        : null,
    };
  } catch {
    return null;
  }
}
