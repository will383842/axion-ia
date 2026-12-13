import { prisma } from "@/lib/prisma";
import { capturerException } from "@/lib/observability/sentry-capture";
import { hashEmailForLookup } from "@/lib/security/email-hash";

/**
 * trim, minuscules, retrait de « +étiquette » ; retrait des points de la partie
 * locale pour gmail.com / googlemail.com (googlemail.com est ramené à gmail.com : même boîte).
 */
export function normaliserEmail(email: string): string {
  const brut = email.trim().toLowerCase();
  const arobase = brut.lastIndexOf("@");
  if (arobase < 1) return brut;
  let local = brut.slice(0, arobase);
  let domaine = brut.slice(arobase + 1);
  // googlemail.com et gmail.com sont la même boîte : on ramène au second.
  if (domaine === "googlemail.com") domaine = "gmail.com";
  const plus = local.indexOf("+");
  if (plus > 0) local = local.slice(0, plus);
  if (domaine === "gmail.com") local = local.replaceAll(".", "");
  return `${local}@${domaine}`;
}

export type Interdiction =
  { interdit: false } | { interdit: true; id: string | null; depuis: Date };

/**
 * Point d'entrée UNIQUE des gardes : lecture de la table `reservations_interdites`
 * (interdictions actives seulement, c'est-à-dire non levées).
 * L'empreinte porte sur l'adresse NORMALISÉE, comme à l'écriture.
 *
 * Base indisponible : on laisse réserver (une panne ne doit pas fermer la prise de
 * rendez-vous) et l'erreur part à Sentry.
 */
export async function lireInterdiction(email: string): Promise<Interdiction> {
  try {
    const empreinte = hashEmailForLookup(normaliserEmail(email));
    if (!empreinte) return { interdit: false };
    const ligne = await prisma.interdictionReservation.findFirst({
      where: { emailHash: empreinte, leveLe: null },
      orderBy: { creeLe: "asc" },
      select: { id: true, creeLe: true },
    });
    if (ligne) return { interdit: true, id: ligne.id, depuis: ligne.creeLe };
  } catch (e) {
    capturerException(e, { tags: { service: "lire-interdiction" } });
  }
  return { interdit: false };
}

/**
 * Date de la réservation : `invitee.created_at` de la réponse de l'API Calendly, à défaut
 * la date de capture de la ligne.
 */
export function dateDeReservation(createdAt: unknown, repli: Date | null | undefined): Date | null {
  if (typeof createdAt === "string") {
    const d = new Date(createdAt);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return repli && !Number.isNaN(repli.getTime()) ? repli : null;
}

/**
 * Fonction UNIQUE qui décide si une réservation est bloquée : adresse interdite ET
 * réservation faite à partir de la date d'interdiction (jamais avant). Sans date de
 * réservation, ou en cas d'erreur, la réservation n'est PAS bloquée (l'erreur est journalisée).
 */
export async function reservationBloquee(p: {
  email: string | null | undefined;
  reserveLe: Date | null | undefined;
}): Promise<boolean> {
  try {
    if (!p.email || !p.reserveLe || Number.isNaN(p.reserveLe.getTime())) return false;
    const interdiction = await lireInterdiction(p.email);
    return interdiction.interdit && p.reserveLe.getTime() >= interdiction.depuis.getTime();
  } catch (e) {
    capturerException(e, { tags: { service: "reservation-bloquee" } });
    return false;
  }
}
