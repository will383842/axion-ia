/**
 * Fiche CRM6 — un apporteur contresigné est-il arrivé dans le CRM ? Lecture seule de
 * `crm_reseau_synchro`, écrite par `reseau-apporteur.ts`. ÉTEINT avec le canal : aucune requête.
 *
 * Ne lève JAMAIS : table absente (P2021, fenêtre app/worker) ou panne rendent `non_disponible`.
 */

import { idsDossiersEssai } from "@/features/apporteurs-reseau/dossiers-essai-lecture";
import { lireIdsContresignes } from "@/features/apporteurs-reseau/ids-contresignes";
import { prisma } from "@/lib/prisma";

import { isCrmSyncReseauEnabled } from "./config";

/** Au-delà, le renvoi hebdomadaire a du retard. */
const ANCIEN_APRES_MS = 8 * 24 * 60 * 60 * 1000;
const PAGE = 500;

const SELECT_ETAT = {
  acquitteLe: true,
  empreinteRefusee: true,
  refuseLe: true,
  dernierEssaiLe: true,
  dernierCode: true,
} as const;

export interface LigneSuivi {
  acquitteLe: Date | null;
  empreinteRefusee: string | null;
  refuseLe: Date | null;
  dernierEssaiLe: Date | null;
  dernierCode: string | null;
}

export type EtatSuivi =
  | { etat: "en_attente"; dernierEssaiLe: Date | null }
  | { etat: "refuse"; refuseLe: Date }
  | { etat: "ignore"; ignoreLe: Date }
  | { etat: "dernier_essai_echoue"; dernierSuccesLe: Date; dernierEssaiLe: Date }
  /** `etape` (le mot) : posée par la fiche quand le CRM l'a reçue telle qu'elle est aujourd'hui. */
  | { etat: "synchronise"; acquitteLe: Date; etape?: string };

export type SuiviReseau = EtatSuivi | { etat: "non_disponible" };

export interface CompteursReseau {
  contresignes: number;
  /** Arrivés au moins une fois (accusé de réception). */
  recus: number;
  /** Refus en cours, arrivé auparavant ou non. */
  refuses: number;
  /** Dernier envoi ignoré par le CRM, arrivé auparavant ou non. Jamais compté dans `refuses`. */
  ignores: number;
  /** Ni accusé de réception, ni envoi ignoré (un envoi ignoré prouve que le CRM a la fiche). */
  jamaisRecus: number;
  /** Dernier succès de plus de 8 jours (compris dans `recus`). */
  recusAnciens: number;
  /** Contresignés reconnus « dossiers d'essai » : non envoyés, hors des autres nombres. */
  essaisEcartes: number;
}

/**
 * L'ordre des règles compte. Un succès écrit `dernierEssaiLe` AVANT l'envoi et `acquitteLe` APRÈS
 * la réponse (et efface le refus) : seul un essai strictement postérieur est un échec.
 */
export function etatSuivi(ligne: LigneSuivi | null): EtatSuivi {
  const refuseLe = ligne?.empreinteRefusee ? ligne.refuseLe : null;
  if (!ligne || (!ligne.acquitteLe && !refuseLe))
    return { etat: "en_attente", dernierEssaiLe: ligne?.dernierEssaiLe ?? null };
  // `reseau-apporteur.ts` pose `refuseLe` aussi sur « 200_ignore » (nouvel essai après 24 h).
  if (refuseLe && ligne.dernierCode === "200_ignore") return { etat: "ignore", ignoreLe: refuseLe };
  if (refuseLe) return { etat: "refuse", refuseLe };
  const acquitteLe = ligne.acquitteLe!;
  const essai = ligne.dernierEssaiLe;
  if (essai && essai.getTime() > acquitteLe.getTime())
    return { etat: "dernier_essai_echoue", dernierSuccesLe: acquitteLe, dernierEssaiLe: essai };
  return { etat: "synchronise", acquitteLe };
}

/** Seul un code court sort au journal : un message Prisma peut citer l'hôte. */
function signaler(err: unknown): void {
  const code = (err as { code?: unknown } | null)?.code;
  const court = typeof code === "string" && /^[A-Z0-9_]{1,16}$/.test(code) ? code : "inconnu";
  console.error("[crm-reseau] suivi_non_disponible", court);
}

/** `null` : canal éteint, rien à montrer. */
export async function lireSuiviReseau(apporteurId: string): Promise<SuiviReseau | null> {
  if (!isCrmSyncReseauEnabled()) return null;
  try {
    const ligne = await prisma.crmReseauSynchro.findUnique({
      where: { apporteurId },
      select: SELECT_ETAT,
    });
    return etatSuivi(ligne);
  } catch (err) {
    signaler(err);
    return { etat: "non_disponible" };
  }
}

/** Des nombres seulement. `null` : canal éteint. */
export async function compterSuiviReseau(): Promise<CompteursReseau | "non_disponible" | null> {
  if (!isCrmSyncReseauEnabled()) return null;
  try {
    // Les dossiers d'essai ne partent pas au CRM : ils ne sont pas « jamais reçus ».
    const contresignes = await lireIdsContresignes();
    const essais = await idsDossiersEssai(contresignes);
    const ids = contresignes.filter((id) => !essais.has(id));
    const bilan = { contresignes: ids.length, recus: 0, refuses: 0, ignores: 0, recusAnciens: 0 };
    let ignoresSansAccuse = 0;
    const limite = Date.now() - ANCIEN_APRES_MS;
    for (let debut = 0; debut < ids.length; debut += PAGE) {
      const lignes = await prisma.crmReseauSynchro.findMany({
        where: { apporteurId: { in: ids.slice(debut, debut + PAGE) } },
        select: SELECT_ETAT,
      });
      for (const ligne of lignes) {
        const { etat } = etatSuivi(ligne);
        if (etat === "refuse") bilan.refuses += 1;
        if (etat === "ignore") {
          bilan.ignores += 1;
          if (!ligne.acquitteLe) ignoresSansAccuse += 1;
        }
        if (!ligne.acquitteLe) continue;
        bilan.recus += 1;
        if (ligne.acquitteLe.getTime() < limite) bilan.recusAnciens += 1;
      }
    }
    return {
      ...bilan,
      jamaisRecus: bilan.contresignes - bilan.recus - ignoresSansAccuse,
      essaisEcartes: essais.size,
    };
  } catch (err) {
    signaler(err);
    return "non_disponible";
  }
}
