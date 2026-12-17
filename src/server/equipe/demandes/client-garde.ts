/**
 * Écritures du CLIENT sur sa demande (régime garde, lot L5, plan § 8) : choisir un moment de rappel,
 * dire « je n'ai pas été appelé(e) ».
 *
 * Chaque écriture est CONDITIONNELLE (`updateMany` avec la colonne à `null` dans le `where`) : deux POST
 * simultanés ou rejoués, un seul écrit, l'autre rend « deja ». Aucun nom, aucune coordonnée ni dans les
 * journaux ni dans les retours. Aucune migration : les colonnes viennent du lot L2.
 */
import { prisma } from "@/lib/prisma";
import { creneauxClient } from "@/lib/equipe/garde-demande";
import { REGIME_GARDE } from "./garde-repository";

type Db = Pick<typeof prisma, "teamMemberDemande">;

export type ResultatClient = "ok" | "deja" | "introuvable" | "indisponible";

function codeAbsent(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

export interface VueClient {
  rappelPersonneAt: Date | null;
  rappelPersonneIssue: string | null;
  clientCreneau: string | null;
  clientRienRecuAt: Date | null;
}

/** Ce que la page affiche. Hors régime garde ou colonnes absentes : `null`. */
export async function lireVueClient(demandeId: string, db: Db = prisma): Promise<VueClient | null> {
  try {
    const l = await db.teamMemberDemande.findUnique({
      where: { id: demandeId },
      select: {
        regime: true,
        rappelPersonneAt: true,
        rappelPersonneIssue: true,
        clientCreneau: true,
        clientRienRecuAt: true,
      },
    });
    if (!l || l.regime !== REGIME_GARDE) return null;
    return {
      rappelPersonneAt: l.rappelPersonneAt,
      rappelPersonneIssue: l.rappelPersonneIssue,
      clientCreneau: l.clientCreneau,
      clientRienRecuAt: l.clientRienRecuAt,
    };
  } catch (e) {
    if (codeAbsent(e)) return null;
    throw e;
  }
}

/** Les codes de créneau que cette demande propose (jamais une valeur libre). */
export function creneauxProposes(rappelPersonneAt: Date): string[] {
  return creneauxClient(rappelPersonneAt).map((c) => c.code);
}

export async function enregistrerCreneauClient(
  demandeId: string,
  code: string,
  maintenant: Date,
  db: Db = prisma,
): Promise<ResultatClient> {
  try {
    const v = await lireVueClient(demandeId, db);
    if (!v || !v.rappelPersonneAt || v.rappelPersonneIssue !== "message_laisse")
      return "introuvable";
    if (v.clientCreneau) return "deja";
    if (!creneauxProposes(v.rappelPersonneAt).includes(code)) return "introuvable";
    const r = await db.teamMemberDemande.updateMany({
      where: { id: demandeId, regime: REGIME_GARDE, clientCreneau: null },
      data: { clientCreneau: code, clientCreneauAt: maintenant },
    });
    return r.count === 1 ? "ok" : "deja";
  } catch (e) {
    if (codeAbsent(e)) return "indisponible";
    throw e;
  }
}

export async function enregistrerRienRecu(
  demandeId: string,
  maintenant: Date,
  db: Db = prisma,
): Promise<ResultatClient> {
  try {
    const v = await lireVueClient(demandeId, db);
    if (!v || !v.rappelPersonneAt) return "introuvable";
    if (v.clientRienRecuAt) return "deja";
    const r = await db.teamMemberDemande.updateMany({
      where: { id: demandeId, regime: REGIME_GARDE, clientRienRecuAt: null },
      data: { clientRienRecuAt: maintenant },
    });
    return r.count === 1 ? "ok" : "deja";
  } catch (e) {
    if (codeAbsent(e)) return "indisponible";
    throw e;
  }
}
