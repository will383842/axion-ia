/**
 * Lecture des textes d'une page de collaborateur. « La plus récente en vigueur gagne », toutes versions.
 * Lu par l'aperçu de « Ma page » (bloc b), la console (CON-1a, bloc a), la page publique (GAB-1, bloc d)
 * et le worker (RED-1b). Aucun d'eux n'importe le code de génération de contenu.
 * Stub de build et table absente (P2021) tolérés : `{}`, l'appelant retombe sur la réponse brute.
 */
import { corrigerMarque } from "@/lib/equipe/corriger-marque";
import { prisma } from "@/lib/prisma";
import type { IdQuestion, StatutTexte, VersionTexte } from "./types";

type DbLecture = Pick<typeof prisma, "teamMemberTexte">;

function isStubDatabase(): boolean {
  return process.env["DATABASE_URL"]?.includes("stub.invalid") ?? false;
}

function estTableAbsente(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2021";
}

export interface TexteEnVigueur {
  texte: string;
  version: VersionTexte;
  changeLeFond: boolean;
  creeLe: Date;
}

export interface TexteVersion {
  id: string;
  version: VersionTexte;
  statut: StatutTexte;
  texte: string;
  auteur: string;
  changeLeFond: boolean;
  creeLe: Date;
}

export async function lireTextesEnVigueur(
  memberId: string,
  db: DbLecture = prisma,
): Promise<Record<IdQuestion, TexteEnVigueur>> {
  if (isStubDatabase()) return {};
  try {
    const lignes = await db.teamMemberTexte.findMany({
      where: { memberId, statut: "en_vigueur" },
      orderBy: { creeLe: "desc" },
    });
    const r: Record<IdQuestion, TexteEnVigueur> = {};
    const recentes = [...lignes].sort((a, b) => b.creeLe.getTime() - a.creeLe.getTime());
    for (const l of recentes) {
      if (r[l.section]) continue; // la première rencontrée est la plus récente
      r[l.section] = {
        texte: corrigerMarque(l.texte),
        version: l.version as VersionTexte,
        changeLeFond: l.changeLeFond,
        creeLe: l.creeLe,
      };
    }
    return r;
  } catch (e) {
    if (estTableAbsente(e)) return {};
    throw e;
  }
}

/** Pour la console : toutes les versions de chaque question, du plus récent au plus ancien. */
export async function lireToutesVersions(
  memberId: string,
  db: DbLecture = prisma,
): Promise<Record<IdQuestion, TexteVersion[]>> {
  if (isStubDatabase()) return {};
  try {
    const lignes = await db.teamMemberTexte.findMany({
      where: { memberId },
      orderBy: { creeLe: "desc" },
    });
    const r: Record<IdQuestion, TexteVersion[]> = {};
    const recentes = [...lignes].sort((a, b) => b.creeLe.getTime() - a.creeLe.getTime());
    for (const l of recentes) {
      (r[l.section] ??= []).push({
        id: l.id,
        version: l.version as VersionTexte,
        statut: l.statut as StatutTexte,
        texte: l.texte,
        auteur: l.auteur,
        changeLeFond: l.changeLeFond,
        creeLe: l.creeLe,
      });
    }
    return r;
  } catch (e) {
    if (estTableAbsente(e)) return {};
    throw e;
  }
}

/** La ligne en vigueur, sinon la réponse brute, sinon `null`. */
export function texteAffiche(
  enVigueur: Record<IdQuestion, Pick<TexteEnVigueur, "texte">>,
  reponsesBrutes: Record<IdQuestion, string | null | undefined>,
  question: IdQuestion,
): string | null {
  const v = enVigueur[question]?.texte;
  if (typeof v === "string" && v.trim() !== "") return corrigerMarque(v);
  const brut = reponsesBrutes[question];
  return typeof brut === "string" && brut.trim() !== "" ? corrigerMarque(brut) : null;
}
