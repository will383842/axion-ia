// Lecture et calculs purs de la page « À relire » (lot L2 de F156).

import { libelleRetenuePorte } from "@/server/content-gen/porte-qualite/libelles";
import { empreinteSortie } from "@/server/content-gen/porte-qualite/empreinte";
import { extractJobTitle } from "@/server/content-gen/shared/admin-labels";
import { adresseFinale } from "@/server/content-gen/publication/adresse-finale";
import { familleDe, type Famille } from "../famille";
import { enPhrases, problemesAvantPublication } from "./points-en-doute";

export type FiltreRelire = "tous" | "guides" | "villes" | "actualites";

export const FILTRES: ReadonlyArray<{ valeur: FiltreRelire; libelle: string }> = [
  { valeur: "tous", libelle: "Tous" },
  { valeur: "guides", libelle: "Guides" },
  { valeur: "villes", libelle: "Villes" },
  { valeur: "actualites", libelle: "Actualités" },
];

const FAMILLE_DU_FILTRE: Readonly<Record<Exclude<FiltreRelire, "tous">, Famille>> = {
  guides: "guide",
  villes: "ville",
  actualites: "actualite",
};

/** Lit `?filtre=` ; toute valeur inconnue donne « tous ». */
export function lireFiltre(brut: string | string[] | undefined): FiltreRelire {
  const v = Array.isArray(brut) ? brut[0] : brut;
  return FILTRES.some((f) => f.valeur === v) ? (v as FiltreRelire) : "tous";
}

export interface FicheARelire {
  /** Fiche de relecture en attente ; `null` = aucune : « Lire » seulement. */
  readonly reviewId: string | null;
  readonly jobId: string;
  readonly titre: string;
  readonly famille: Famille;
  /** Note qualité (0-100) ; `null` = pas encore jugée. */
  readonly note: number | null;
  readonly campagne: string | null;
  readonly creeLe: Date;
  /** Empreinte du texte affiché ; `null` si la sortie n'a pas de corps exploitable. */
  readonly empreinte: string | null;
  /** « Retenu par la porte qualité : … » ; `null` si la porte n'a rien retenu. */
  readonly retenuePorte: string | null;
  /** « Publier quand même » (super_admin seulement) : problèmes à lire avant de confirmer. */
  readonly problemes?: ReadonlyArray<string>;
}

/** Un job `needs_review` tel que la page le lit (voir `filtreARelire()`). */
export interface LigneBrute {
  readonly id: string;
  readonly createdAt: Date;
  readonly completedAt: Date | null;
  readonly contentType: string;
  readonly anchorVilleSlug: string | null;
  readonly qualityScore: number | null;
  readonly outputJsonRaw: unknown;
  readonly campaign: { readonly name: string } | null;
  readonly reviewQueue: { readonly id: string; readonly status: string } | null;
  /** Message du job (`porte_…` quand la porte a retenu la fiche). Absent chez un appelant ancien. */
  readonly errorMessage?: string | null;
  readonly inputPayload?: unknown;
}

export function ficheDepuisLigne(l: LigneBrute): FicheARelire {
  return {
    reviewId: l.reviewQueue?.status === "pending" ? l.reviewQueue.id : null,
    jobId: l.id,
    titre: extractJobTitle(l.outputJsonRaw) ?? "Sans titre",
    famille: familleDe({ contentType: l.contentType, anchorVilleSlug: l.anchorVilleSlug }),
    note: l.qualityScore,
    campagne: l.campaign?.name ?? null,
    creeLe: l.completedAt ?? l.createdAt,
    empreinte: empreinteSortie(l.outputJsonRaw),
    retenuePorte: libelleRetenuePorte(l.errorMessage),
  };
}

/** La fiche avec ses problèmes (lecture pure, sans base), pour « Publier quand même ». */
export function avecProblemes(l: LigneBrute, seuil: number): FicheARelire {
  const fiche = ficheDepuisLigne(l);
  if (!fiche.reviewId) return fiche;
  const adresse = adresseFinale({
    id: l.id,
    contentType: l.contentType,
    inputPayload: l.inputPayload,
    outputJsonRaw: l.outputJsonRaw,
  });
  const points = problemesAvantPublication(l.contentType, l.outputJsonRaw, adresse, {
    note: l.qualityScore,
    seuil,
    porte: fiche.retenuePorte,
  });
  return { ...fiche, problemes: enPhrases(points) };
}

export function filtrer(
  fiches: ReadonlyArray<FicheARelire>,
  filtre: FiltreRelire,
): ReadonlyArray<FicheARelire> {
  if (filtre === "tous") return fiches;
  return fiches.filter((f) => f.famille === FAMILLE_DU_FILTRE[filtre]);
}

export function compterParFamille(
  fiches: ReadonlyArray<FicheARelire>,
): Readonly<Record<FiltreRelire, number>> {
  const c = { tous: fiches.length, guides: 0, villes: 0, actualites: 0 };
  for (const f of fiches) {
    if (f.famille === "guide") c.guides += 1;
    else if (f.famille === "ville") c.villes += 1;
    else c.actualites += 1;
  }
  return c;
}

/** Sous le seuil = note connue et strictement inférieure (même règle que `approveReview`). */
export function estSousSeuil(note: number | null, seuil: number): boolean {
  return note !== null && note < seuil;
}

export type NiveauNote = "ok" | "moy" | "bas" | "inconnu";

/** Vert à partir du seuil + 10, orange entre le seuil et seuil + 10, rouge sous le seuil. */
export function niveauNote(note: number | null, seuil: number): NiveauNote {
  if (note === null) return "inconnu";
  if (note < seuil) return "bas";
  return note < seuil + 10 ? "moy" : "ok";
}

export const LIBELLE_NIVEAU: Readonly<Record<NiveauNote, string>> = {
  ok: "bonne",
  moy: "juste au-dessus du seuil",
  bas: "sous le seuil",
  inconnu: "non jugée",
};

/** « il y a 3 h », « il y a 2 jours » : instant figé par requête. */
export function ecritIlYa(depuis: Date, maintenant: Date): string {
  const min = Math.max(0, Math.floor((maintenant.getTime() - depuis.getTime()) / 60_000));
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const j = Math.floor(h / 24);
  return j === 1 ? "il y a 1 jour" : `il y a ${j} jours`;
}
