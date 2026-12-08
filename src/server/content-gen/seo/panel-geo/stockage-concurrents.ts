/**
 * G8 · Stockage SANS migration : la liste de concurrents (`geo_panel_concurrents`) et les réponses
 * gardées, une ligne `ContentGenConfig` par mois (`seo:geo-reponses:AAAA-MM`), conservées 3 mois puis vidées (jamais supprimées).
 * Une erreur de base REMONTE à l'appelant ; la tâche du panel l'attrape pour ne jamais perdre la mesure.
 */
import type { PrismaClient } from "../../../../../prisma/generated/client";
import {
  analyserSaisie,
  CLE_CONFIG_CONCURRENTS,
  lireConfigConcurrents,
  type ConfigConcurrents,
  type ReponseGardee,
} from "./concurrents";

export const PREFIXE_REPONSES = "seo:geo-reponses:";
export const MOIS_CONSERVES = 3;
/** Réponses gardées au plus par mois (4 moteurs × 3 questions × ~22 jours ouvrés = 264 : large marge). */
export const REPONSES_MAX_PAR_MOIS = 1500;

type Base = Pick<PrismaClient, "contentGenConfig">;

export const cleMois = (jour: string): string => `${PREFIXE_REPONSES}${jour.slice(0, 7)}`;

export async function lireConfig(prisma: Base): Promise<ConfigConcurrents> {
  const l = await prisma.contentGenConfig.findUnique({
    where: { key: CLE_CONFIG_CONCURRENTS },
    select: { value: true },
  });
  return lireConfigConcurrents(l?.value);
}

export function moisAvant(jour: string, n: number): string {
  const [a, m] = [Number(jour.slice(0, 4)), Number(jour.slice(5, 7))];
  const total = a * 12 + (m - 1) - n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

export function reponsesDuMois(valeur: unknown): ReponseGardee[] {
  const brut =
    valeur && typeof valeur === "object" ? (valeur as { reponses?: unknown }).reponses : undefined;
  return Array.isArray(brut) ? (brut as ReponseGardee[]) : [];
}

/** Ajoute (ou remplace) la réponse du jour pour cette question et ce moteur, puis retire les mois trop anciens. */
export async function garderReponse(prisma: Base, r: ReponseGardee): Promise<void> {
  const key = cleMois(r.date);
  const actuel = await prisma.contentGenConfig.findUnique({
    where: { key },
    select: { value: true },
  });
  const autres = reponsesDuMois(actuel?.value).filter(
    (x) => !(x.date === r.date && x.questionId === r.questionId && x.moteur === r.moteur),
  );
  const reponses = [...autres, r].slice(-REPONSES_MAX_PAR_MOIS);
  const json = JSON.parse(JSON.stringify({ reponses })) as object;
  await prisma.contentGenConfig.upsert({
    where: { key },
    update: { value: json },
    create: {
      key,
      value: json,
      description: "Réponses d'IA gardées du panel, avec mentions de concurrents (G8)",
    },
  });
  // Neutralise (ne supprime pas : cliquet RGPD « les suppressions ne font que baisser ») les mois
  // au-delà de la rétention : la ligne reste, son contenu est vidé. Idempotent, sans effet sur les mois récents.
  await prisma.contentGenConfig.updateMany({
    where: {
      key: {
        startsWith: PREFIXE_REPONSES,
        lt: `${PREFIXE_REPONSES}${moisAvant(r.date, MOIS_CONSERVES)}`,
      },
    },
    data: { value: { reponses: [] } },
  });
}

export type ResultatEnregistrement =
  | { readonly issue: "enregistre"; readonly nb: number; readonly actif: boolean }
  | { readonly issue: "refuse"; readonly raison: string };

/** Valide TOUTE la saisie puis écrit. `actif: false` éteint la collecte sans effacer la liste. */
export async function enregistrerConcurrents(
  prisma: Base,
  saisie: string,
  actif: boolean,
): Promise<ResultatEnregistrement> {
  const r = analyserSaisie(saisie);
  if (!r.ok) return { issue: "refuse", raison: r.raison };
  const json = JSON.parse(JSON.stringify({ actif, concurrents: r.concurrents })) as object;
  await prisma.contentGenConfig.upsert({
    where: { key: CLE_CONFIG_CONCURRENTS },
    update: { value: json },
    create: {
      key: CLE_CONFIG_CONCURRENTS,
      value: json,
      description: "Concurrents suivis dans les réponses d'IA (G8) : jamais dans le dépôt",
    },
  });
  return { issue: "enregistre", nb: r.concurrents.length, actif };
}
