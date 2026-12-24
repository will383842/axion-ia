/**
 * Lot L8-5 — l'INSTANT RÉEL où Axion a annulé une mission (contrat-cadre art. 11).
 *
 * Le moteur passe une fois par heure, de 8 h à 19 h : l'heure de son passage n'est
 * pas celle de l'annulation. L'instant se lit dans les traces écrites au moment du geste :
 *   - session annulée ou reportée : la dernière `FormationTransition` vers ce statut ;
 *   - formateur retiré de la session : sa dernière ligne `SessionFormateurRetire`.
 * Des deux, le plus ancien, jamais antérieur à l'acceptation. Introuvable ou
 * illisible : `null` — l'appelant retient et un humain vérifie.
 *
 * Module NEUTRE (Prisma seulement) : le worker le charge.
 */

import { prisma } from "@/lib/prisma";

export interface FaitsInstantAnnulation {
  readonly sessionId: string;
  readonly trainerId: string;
  /** Statut de la SESSION. */
  readonly sessionStatut: string;
  /** La mission est retirée, ou le formateur n'est plus affecté. */
  readonly retire: boolean;
  /** « J'accepte », à défaut l'accord noté hors outil. */
  readonly accepteeAt: Date | null;
}

export async function instantAnnulation(f: FaitsInstantAnnulation): Promise<Date | null> {
  try {
    const [transition, retrait] = await Promise.all([
      f.sessionStatut === "annulee" || f.sessionStatut === "reportee"
        ? prisma.formationTransition.findFirst({
            where: { sessionId: f.sessionId, toStatus: f.sessionStatut },
            orderBy: { createdAt: "desc" },
            select: { createdAt: true },
          })
        : null,
      // Seulement s'il est retiré : un ancien retrait suivi d'un retour ne compte pas.
      f.retire
        ? prisma.sessionFormateurRetire.findFirst({
            where: { sessionId: f.sessionId, trainerId: f.trainerId },
            orderBy: { retireAt: "desc" },
            select: { retireAt: true },
          })
        : null,
    ]);
    const apres = [transition?.createdAt, retrait?.retireAt]
      .filter((d): d is Date => d instanceof Date)
      .filter((d) => f.accepteeAt === null || d.getTime() >= f.accepteeAt.getTime())
      .sort((a, b) => a.getTime() - b.getTime());
    return apres[0] ?? null;
  } catch {
    return null;
  }
}

const SAISIE_PARIS = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

/** « AAAA-MM-JJTHH:MM » à l'heure de Paris, pour un champ `datetime-local`. */
export function saisieParis(d: Date): string {
  return SAISIE_PARIS.format(d).replace(" ", "T");
}
