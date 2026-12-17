/**
 * Refus de mise en ligne fondés sur l'examen (RED-4i). Une seule source : `refusExamen` est appelée par
 * `validerEtPublier` (avant toute écriture) ET par `publierFicheEquipe` (dans la mise en ligne elle-même).
 * `verifierForcage` est la seule porte de « Publier quand même » ; elle revérifie tout, y compris l'étage 0,
 * sur l'état réel de la fiche au moment de l'appel.
 *
 * Éteint (`equipe.examen_pages`) : aucun refus, la mise en ligne se comporte comme avant.
 */
import { prisma } from "@/lib/prisma";
import { gardesLegales } from "./gardes";
import { construireDossierPage } from "./dossier";
import { phraseDeRaison } from "./libelles";
import {
  CLES_EQUIPE,
  interrupteurEquipeActif,
  lireAutorisesForcage,
} from "@/server/equipe/interrupteurs";

export const MESSAGE_EXAMEN_NON_PRETE =
  "La page ne peut pas encore être mise en ligne : la relecture automatique ne l'a pas déclarée prête. Ouvrez la fiche, cliquez sur « Relancer l'examen », attendez le résultat, puis réessayez.";
export const MESSAGE_FORCAGE_RESERVE = "Action réservée.";
export const MOTIF_FORCAGE_MIN = 20;
export const MOTIF_FORCAGE_MAX = 500;

export interface ExamenPourPublication {
  readonly id: string;
  readonly etat: string;
  readonly verdict: string | null;
  readonly empreinteDossier: string | null;
}

export interface EtatExamenPourPublication {
  readonly interrupteurActif: boolean;
  readonly examen: ExamenPourPublication | null;
  /** Empreinte de la page telle qu'elle est maintenant ; `null` : non calculable. */
  readonly empreinteActuelle: string | null;
}

/** Vrai si l'examen jugeait une autre version de la page que celle d'aujourd'hui (ou si on ne sait pas). */
export function examenPerime(e: EtatExamenPourPublication): boolean {
  const x = e.examen;
  if (!x || !x.empreinteDossier || !e.empreinteActuelle) return true;
  return x.empreinteDossier !== e.empreinteActuelle;
}

/** `null` : rien à refuser. Sinon le message, mot pour mot. */
export function refusExamen(e: EtatExamenPourPublication): string | null {
  if (!e.interrupteurActif) return null;
  const x = e.examen;
  if (!x || x.etat !== "termine" || x.verdict !== "prete" || examenPerime(e)) {
    return MESSAGE_EXAMEN_NON_PRETE;
  }
  return null;
}

/** Lit l'interrupteur, le dernier examen et l'empreinte actuelle. Une erreur de lecture se lit comme « pas prête ». */
export async function lireEtatExamen(
  memberId: string,
  db: Pick<typeof prisma, "teamPageExamen"> = prisma,
): Promise<EtatExamenPourPublication> {
  const interrupteurActif = await interrupteurEquipeActif(CLES_EQUIPE.examenPages);
  if (!interrupteurActif) return { interrupteurActif, examen: null, empreinteActuelle: null };
  try {
    const examen = await db.teamPageExamen.findFirst({
      where: { memberId },
      orderBy: { creeLe: "desc" },
      select: { id: true, etat: true, verdict: true, empreinteDossier: true },
    });
    const empreinteActuelle = examen
      ? ((await construireDossierPage(memberId))?.empreinte ?? null)
      : null;
    return { interrupteurActif, examen, empreinteActuelle };
  } catch {
    return { interrupteurActif, examen: null, empreinteActuelle: null };
  }
}

export type ResultatForcage =
  { ok: true; examenId: string } | { ok: false; erreur: string; code: string };

/**
 * Toutes les conditions du forçage, dans l'ordre, avant toute écriture. `bloquee` n'est jamais forçable ;
 * l'étage 0 est rejoué sur l'état réel de la fiche.
 */
export async function verifierForcage(e: {
  memberId: string;
  userId: string;
  examenId: string;
  motif: string;
}): Promise<ResultatForcage> {
  const reserve = { ok: false as const, erreur: MESSAGE_FORCAGE_RESERVE, code: "reserve" };
  if (!(await lireAutorisesForcage()).includes(e.userId)) return reserve;

  const motif = e.motif.trim();
  if (motif.length < MOTIF_FORCAGE_MIN || motif.length > MOTIF_FORCAGE_MAX) {
    return { ok: false, erreur: "Le motif est nécessaire (20 à 500 caractères).", code: "motif" };
  }

  const etat = await lireEtatExamen(e.memberId);
  const x = etat.examen;
  if (!etat.interrupteurActif || !x || x.id !== e.examenId || x.etat !== "termine") {
    return { ok: false, erreur: "La page a changé : relancez l'examen.", code: "changee" };
  }
  if (x.verdict === "bloquee") {
    return { ok: false, erreur: "Mise en ligne impossible.", code: "bloquee" };
  }
  const forcable = x.verdict === "a_refaire" || x.verdict === "non_rendu" || examenPerime(etat);
  if (!forcable) {
    return {
      ok: false,
      erreur: "La page est prête : mettez-la en ligne normalement.",
      code: "prete",
    };
  }

  // Étage 0 rejoué maintenant : un retrait, un refus, un consentement retiré ou un numéro apparu bloquent.
  const dossier = await construireDossierPage(e.memberId);
  const membre = dossier
    ? null
    : await prisma.teamMember.findUnique({ where: { id: e.memberId }, select: { id: true } });
  if (!dossier) {
    return {
      ok: false,
      erreur: membre ? "La page n'est pas assez complète." : "Fiche introuvable.",
      code: "incomplete",
    };
  }
  const gardes = gardesLegales(dossier.etatGardes);
  if (!gardes.ok) {
    const code = gardes.codes[0]!;
    return {
      ok: false,
      erreur: `Mise en ligne impossible : ${phraseDeRaison(code) ?? code}`,
      code: `garde-${code}`,
    };
  }
  return { ok: true, examenId: x.id };
}
