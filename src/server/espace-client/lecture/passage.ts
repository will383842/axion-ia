/**
 * Espace client (ADR 0086, lot L7) : depuis quand cette fiche est-elle l'entreprise d'aujourd'hui ?
 *
 * Une fiche a pu être celle d'un particulier, ou d'une autre entreprise (SIREN remplacé). Rien d'antérieur
 * n'est montré. La seule source est le journal d'activité. Dans le doute, une date sûre, jamais `null` :
 * `null` veut dire « a toujours été cette entreprise », et il faut une preuve pour l'écrire.
 */
import { prisma } from "@/lib/prisma";

/**
 * Depuis cette date, une fiche qui porte une pièce ne change plus de type : toute pièce qui existe est donc
 * née après le passage en entreprise. Mise en ligne de la règle, arrondie vers le tard.
 */
export const REGLE_SANS_PIECE_DEPUIS = new Date("2026-11-19T00:00:00Z");

/**
 * Depuis cette date, la trace d'un changement de type s'écrit dans sa transaction : pour une fiche créée
 * après, l'absence de trace est une preuve. Mise en ligne, arrondie vers le tard.
 */
export const TRACE_SURE_DEPUIS = new Date("2026-12-27T20:00:00Z");

export interface TraceDeFiche {
  readonly action: string;
  readonly changes: unknown;
  readonly createdAt: Date;
}

export type Passage =
  /** Rien d'émis avant `emisDepuis` n'est montré. `null` : aucune borne, et c'est prouvé. */
  | { readonly etat: "connu"; readonly emisDepuis: Date | null }
  /** Le journal contredit la fiche (elle se dit entreprise, il dit particulier) : aucun périmètre. */
  | { readonly etat: "incoherent" };

const TYPE_CHANGE = "qualiopi.client.type_change";
const SIREN_CHANGE = "qualiopi.client.siren_change";
const ACTIONS = ["qualiopi.client.create", "qualiopi.client.update", TYPE_CHANGE, SIREN_CHANGE];

const objet = (v: unknown): Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

const plusTardive = (a: Date | null, b: Date | null): Date | null =>
  a === null || (b !== null && b > a) ? b : a;

/** PURE. `traces` : de la plus ancienne à la plus récente. La fiche est de type entreprise. */
export function passageDepuisTraces(creeeLe: Date, traces: readonly TraceDeFiche[]): Passage {
  let type: unknown;
  let passageDeType: Date | null = null;
  let siren: string | null = null;
  let passageDeSiren: Date | null = null;

  for (const t of traces) {
    const c = objet(t.changes);

    const change = t.action === TYPE_CHANGE;
    const typeLu = change ? (c["typeApres"] ?? "illisible") : c["type"];
    if (typeLu !== undefined) {
      const revient = type !== undefined && type !== "entreprise";
      if (typeLu === "entreprise" && (change || revient)) passageDeType = t.createdAt;
      type = typeLu;
    }

    // Un premier SIREN posé n'est pas un changement ; une trace illisible en est un.
    if (t.action === SIREN_CHANGE && c["sirenAvant"] !== null) passageDeSiren = t.createdAt;
    // Avant cette trace dédiée, l'ancien SIREN ne se lit que dans la ligne précédente.
    const sirenLu = t.action === SIREN_CHANGE ? c["sirenApres"] : c["siren"];
    if (typeof sirenLu === "string" && sirenLu !== "") {
      if (siren !== null && sirenLu !== siren) passageDeSiren = t.createdAt;
      siren = sirenLu;
    }
  }

  if (type !== undefined && type !== "entreprise") return { etat: "incoherent" };
  const sansTrace = creeeLe >= TRACE_SURE_DEPUIS ? null : REGLE_SANS_PIECE_DEPUIS;
  return { etat: "connu", emisDepuis: plusTardive(passageDeType ?? sansTrace, passageDeSiren) };
}

/** Journal illisible : l'erreur remonte. Un `catch` qui rendrait `null` montrerait tout. */
export async function lirePassage(fiche: {
  readonly id: string;
  readonly createdAt: Date;
}): Promise<Passage> {
  const traces = await prisma.activityLog.findMany({
    where: { targetType: "Client", targetId: fiche.id, action: { in: ACTIONS } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { action: true, changes: true, createdAt: true },
  });
  return passageDepuisTraces(fiche.createdAt, traces);
}
