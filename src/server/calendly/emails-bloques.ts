import { createHash } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { capturerException } from "@/lib/observability/sentry-capture";
import { hashEmailForLookup } from "@/lib/security/email-hash";

/**
 * Adresses interdites de réservation, décision du 07/12/2026 ;
 * ajouter un haché SHA-256 (hex, minuscules) par ligne.
 *
 * Jamais d'adresse en clair dans le dépôt : c'est une donnée personnelle.
 * Le haché porte sur l'adresse NORMALISÉE (voir `normaliserEmail`).
 */
export const EMAILS_BLOQUES_SHA256: ReadonlySet<string> = new Set([
  "2a1b24012813d74e9df950507e24ef7e5eea1e20483f993c3348e8e26a76336f",
  "1de1670e0184db74ce14a38d63645b6550a3a2281bc46e9223f21ad1bfe13215", // adresse de test (example.com), utilisée par les tests
]);

/** Date de la décision, pour les listes en dur (la liste en base aura la sienne). */
const DEPUIS_LISTE_EN_DUR = new Date("2026-12-07T00:00:00.000Z");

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

/** Test synchrone sur la liste en dur. */
export function emailEstBloque(email: string): boolean {
  const h = createHash("sha256").update(normaliserEmail(email)).digest("hex");
  return EMAILS_BLOQUES_SHA256.has(h);
}

export type Interdiction =
  { interdit: false } | { interdit: true; id: string | null; depuis: Date };

/**
 * Point d'entrée UNIQUE des gardes : la liste en dur d'abord, puis la table
 * `reservations_interdites` (interdictions actives seulement, c'est-à-dire non levées).
 * L'empreinte porte sur l'adresse NORMALISÉE, comme à l'écriture.
 *
 * Base indisponible : on laisse réserver (une panne ne doit pas fermer la prise de
 * rendez-vous) et l'erreur part à Sentry.
 */
export async function lireInterdiction(email: string): Promise<Interdiction> {
  if (emailEstBloque(email)) return { interdit: true, id: null, depuis: DEPUIS_LISTE_EN_DUR };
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
