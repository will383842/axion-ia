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

type Adresse = Readonly<Record<string, string | undefined>>;

export interface FiltresJobsLus {
  readonly status?: ContentGenJobStatus;
  readonly contentType?: ContentType;
  readonly templateId?: string;
  readonly serviceSector?: ServiceSector;
  readonly anchorVilleSlug?: string;
  readonly search?: string;
  readonly dateDebut?: string;
  readonly dateFin?: string;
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

function texteBorne(valeur: string | undefined, max: number): string | undefined {
  return valeur && valeur.length <= max ? valeur : undefined;
}

const STATUTS = Object.keys(JOB_STATUS_LABELS_FR) as ReadonlyArray<ContentGenJobStatus>;
const TYPES = Object.keys(CONTENT_TYPE_LABELS_FR) as ReadonlyArray<ContentType>;

export function lireFiltresJobs(sp: Adresse): LectureFiltresJobs {
  const status = parmi(sp["status"], STATUTS);
  const contentType = parmi(sp["contentType"], TYPES);
  const serviceSector = parmi(sp["serviceSector"], SERVICE_SECTORS);
  const dateDebut = lireJour(sp["dateDebut"]) ? sp["dateDebut"] : undefined;
  const dateFin = lireJour(sp["dateFin"]) ? sp["dateFin"] : undefined;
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
    page: lirePage(sp["page"]),
  };
  const { page: _page, ...sansPage } = filtres;
  return { filtres, filtreActif: Object.keys(sansPage).length > 0 };
}
