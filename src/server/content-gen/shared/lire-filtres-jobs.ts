/**
 * Lecture des filtres de l'écran des générations depuis l'adresse de la page.
 *
 * Une valeur inconnue (statut, type, secteur, date, page) est IGNORÉE : la liste
 * s'affiche, sans ce filtre. Avant, `?page=abc` ou `?status=xxx` faisaient échouer
 * la validation côté serveur et l'écran tombait en erreur.
 *
 * Module pur : aucun accès à la base.
 */

import type {
  ContentGenJobStatus,
  ContentType,
  ServiceSector,
} from "../../../../prisma/generated/client";
import { CONTENT_TYPE_LABELS_FR, JOB_STATUS_LABELS_FR } from "./admin-labels";
import { SERVICE_SECTORS } from "./editorial-mix-rules";
import { lireJour } from "./jobs-period";

/** Un paramètre répété (`?a=1&a=2`) arrive en tableau : seules les chaînes sont lues. */
type Adresse = Readonly<Record<string, string | ReadonlyArray<string> | undefined>>;

function chaine(valeur: string | ReadonlyArray<string> | undefined): string | undefined {
  return typeof valeur === "string" && valeur ? valeur : undefined;
}

export interface FiltresJobsLus {
  readonly status?: ContentGenJobStatus;
  readonly contentType?: ContentType;
  readonly templateId?: string;
  readonly serviceSector?: ServiceSector;
  readonly anchorVilleSlug?: string;
  readonly search?: string;
  readonly dateDebut?: string;
  readonly dateFin?: string;
  readonly echecsRecents?: boolean;
  readonly page: number;
}

export interface LectureFiltresJobs {
  readonly filtres: FiltresJobsLus;
  /** Vrai si au moins un filtre VALIDE est appliqué (la page n'est pas un filtre). */
  readonly filtreActif: boolean;
}

const PAGE_MAX = 100_000;

/** Entier ≥ 1 écrit en chiffres seulement, sinon 1. */
export function lirePage(valeur: string | undefined): number {
  if (!valeur || !/^\d{1,6}$/.test(valeur)) return 1;
  const n = Number(valeur);
  return n >= 1 && n <= PAGE_MAX ? n : 1;
}

function parmi<T extends string>(
  valeur: string | undefined,
  permis: ReadonlyArray<T>,
): T | undefined {
  return permis.find((p) => p === valeur);
}

function texteBorne(
  valeur: string | ReadonlyArray<string> | undefined,
  max: number,
): string | undefined {
  const v = chaine(valeur);
  return v && v.length <= max ? v : undefined;
}

const STATUTS = Object.keys(JOB_STATUS_LABELS_FR) as ReadonlyArray<ContentGenJobStatus>;
const TYPES = Object.keys(CONTENT_TYPE_LABELS_FR) as ReadonlyArray<ContentType>;

export function lireFiltresJobs(sp: Adresse): LectureFiltresJobs {
  const status = parmi(chaine(sp["status"]), STATUTS);
  const contentType = parmi(chaine(sp["contentType"]), TYPES);
  const serviceSector = parmi(chaine(sp["serviceSector"]), SERVICE_SECTORS);
  const jourDebut = chaine(sp["dateDebut"]);
  const jourFin = chaine(sp["dateFin"]);
  const dateDebut = jourDebut && lireJour(jourDebut) ? jourDebut : undefined;
  const dateFin = jourFin && lireJour(jourFin) ? jourFin : undefined;
  // Bornes alignées sur la validation de `listJobs` : trop long = ignoré, jamais une erreur.
  const templateId = texteBorne(sp["templateId"], 64);
  const anchorVilleSlug = texteBorne(sp["anchorVilleSlug"], 120);
  const search = texteBorne(sp["search"], 500);
  const filtres: FiltresJobsLus = {
    ...(status ? { status } : {}),
    ...(contentType ? { contentType } : {}),
    ...(templateId ? { templateId } : {}),
    ...(serviceSector ? { serviceSector } : {}),
    ...(anchorVilleSlug ? { anchorVilleSlug } : {}),
    ...(search ? { search } : {}),
    ...(dateDebut ? { dateDebut } : {}),
    ...(dateFin ? { dateFin } : {}),
    ...(chaine(sp["echecs"]) === "recents" ? { echecsRecents: true } : {}),
    page: lirePage(chaine(sp["page"])),
  };
  const { page: _page, ...sansPage } = filtres;
  return { filtres, filtreActif: Object.keys(sansPage).length > 0 };
}
