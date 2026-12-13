import { prisma } from "@/lib/prisma";

import { nouveauCodeReservation } from "./code-reservation";
import { lienReservationActif } from "./interrupteur-lien-reservation";

/**
 * Lecture et pose du code de réservation d'une présentation. Atteint par le worker : aucun `server-only`.
 * Tolère la colonne absente (P2022, fenêtre app/worker : migration pas encore passée) : on rend « rien », jamais
 * une erreur — une déclaration ne doit JAMAIS échouer à cause du lien de réservation.
 */
const ESSAIS_MAX = 5;

function codeErreur(err: unknown): string | null {
  return typeof err === "object" && err !== null && "code" in err
    ? String((err as { code: unknown }).code)
    : null;
}

/** Colonne (P2022) ou table (P2021) pas encore migrée. */
export function colonneReservationAbsente(err: unknown): boolean {
  const c = codeErreur(err);
  return c === "P2022" || c === "P2021";
}

/** Lecture seule : ne crée jamais de code. `null` si aucun, ou colonne absente. */
export async function lireCodeReservation(presentationId: string): Promise<string | null> {
  try {
    const l = await prisma.presentationEntreprise.findUnique({
      where: { id: presentationId },
      select: { codeReservation: true },
    });
    return l?.codeReservation ?? null;
  } catch (err) {
    if (colonneReservationAbsente(err)) return null;
    throw err;
  }
}

/**
 * Les codes de plusieurs présentations (`id → code`), sans jamais lire autre chose. Colonne absente : carte vide.
 * Sert au rapprochement, qui ne doit pas ajouter la colonne à son `select` (il échouerait avant la migration).
 */
export async function lireCodesReservation(ids: readonly string[]): Promise<Map<string, string>> {
  const m = new Map<string, string>();
  if (ids.length === 0) return m;
  try {
    const l = await prisma.presentationEntreprise.findMany({
      where: { id: { in: [...ids] }, codeReservation: { not: null } },
      select: { id: true, codeReservation: true },
    });
    for (const x of l) if (x.codeReservation) m.set(x.id, x.codeReservation);
  } catch (err) {
    if (!colonneReservationAbsente(err)) throw err;
  }
  return m;
}

/**
 * Le code de la présentation, posé s'il manque (jamais remplacé : `codeReservation: null` dans le filtre).
 * Interrupteur éteint : ne pose rien, rend le code déjà là ou `null`. Ne lève jamais pour une colonne absente ;
 * `null` après 5 collisions.
 */
export async function assurerCodeReservation(presentationId: string): Promise<string | null> {
  const existant = await lireCodeReservation(presentationId);
  if (existant || !lienReservationActif()) return existant;
  try {
    for (let essai = 0; essai < ESSAIS_MAX; essai++) {
      const code = nouveauCodeReservation();
      try {
        const r = await prisma.presentationEntreprise.updateMany({
          where: { id: presentationId, codeReservation: null },
          data: { codeReservation: code },
        });
        // 0 ligne : un autre passage a posé le sien entre-temps (ou la présentation n'existe pas).
        return r.count === 1 ? code : await lireCodeReservation(presentationId);
      } catch (err) {
        if (codeErreur(err) !== "P2002") throw err; // collision sur le code : nouvel essai
      }
    }
    return null;
  } catch (err) {
    if (colonneReservationAbsente(err)) return null;
    throw err;
  }
}
