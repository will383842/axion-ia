/** Espace client : les règles PURES des liens, des sessions et des adresses (ADR 0086, lot L4). */
import { createHash, randomBytes } from "node:crypto";

import {
  HEURES_VALIDITE_LIEN,
  JOURS_VALIDITE_INVITATION,
} from "@/lib/email/templates/espace-client-noms";

const HEURE_MS = 3_600_000;
const JOUR_MS = 24 * HEURE_MS;

export type NatureLien = "invitation" | "redemande";

/** Les durées annoncées par l'e-mail : lues au même endroit que lui, jamais recopiées. */
export const DUREE_LIEN_MS: Readonly<Record<NatureLien, number>> = {
  invitation: JOURS_VALIDITE_INVITATION * JOUR_MS,
  redemande: HEURES_VALIDITE_LIEN * HEURE_MS,
};

export const DUREE_PRE_ENTREE_S = 600;
export const DUREE_SESSION_MS = 30 * JOUR_MS;
export const INACTIVITE_MAX_MS = 7 * JOUR_MS;

export const LIENS_MAX_PAR_MEMBRE_ET_HEURE = 3;
/**
 * Liens redemandés par heure, toutes entreprises confondues. Le limiteur d'envoi est partagé (40 e-mails
 * par heure) : le plafond suit le nombre de membres actifs, un pour dix, mais reste sous cette limite pour
 * que convocations et factures passent toujours.
 */
const PLAFOND_LIENS_BAS = 15;
const PLAFOND_LIENS_HAUT = 30;
const MEMBRES_PAR_LIEN = 10;
export function plafondLiensParHeure(membresActifs: number): number {
  const voulu = Math.ceil(membresActifs / MEMBRES_PAR_LIEN);
  // `NaN` rendrait le plafond inopérant : toute valeur illisible vaut la borne basse.
  if (!(voulu > PLAFOND_LIENS_BAS)) return PLAFOND_LIENS_BAS;
  return Math.min(voulu, PLAFOND_LIENS_HAUT);
}
export const FENETRE_LIENS_MS = HEURE_MS;

/** 32 octets au hasard, en base64url (43 caractères). Seule son empreinte va en base. */
export function nouveauJeton(): string {
  return randomBytes(32).toString("base64url");
}

/** La forme exacte de `nouveauJeton`. Le reste n'atteint ni la base, ni un cookie. */
export function aFormeDeJeton(valeur: unknown): valeur is string {
  return typeof valeur === "string" && /^[A-Za-z0-9_-]{43}$/.test(valeur);
}

export interface LienLu {
  readonly expiresAt: Date;
  readonly revokedAt: Date | null;
  readonly usedAt: Date | null;
}

export function lienUtilisable(l: LienLu, maintenant: Date): boolean {
  return l.usedAt === null && l.revokedAt === null && l.expiresAt > maintenant;
}

export interface SessionLue {
  readonly creeLe: Date;
  readonly expiresAt: Date;
  readonly revokedAt: Date | null;
  readonly lastUsedAt: Date | null;
}

export function sessionVivante(s: SessionLue, maintenant: Date): boolean {
  if (s.revokedAt !== null || s.expiresAt <= maintenant) return false;
  const dernier = s.lastUsedAt ?? s.creeLe;
  return maintenant.getTime() - dernier.getTime() < INACTIVITE_MAX_MS;
}

/** Un accès fermé pour ces motifs ne se rouvre pas d'un geste : on invite de nouveau, rien n'est hérité. */
const FERMETURES_DEFINITIVES = new Set(["fusion", "effacement", "entreprise_changee"]);
export const accesRouvrable = (motif: string | null): boolean =>
  !FERMETURES_DEFINITIVES.has(motif ?? "");

/** Boîtes lues à plusieurs : jamais Responsable (qui invite, retire et voit tout). */
const BOITES_PARTAGEES = new Set([
  "accueil",
  "admin",
  "administration",
  "assistance",
  "bonjour",
  "bureau",
  "commercial",
  "compta",
  "comptabilite",
  "contact",
  "contacts",
  "direction",
  "drh",
  "facturation",
  "factures",
  "finance",
  "formation",
  "formations",
  "hello",
  "info",
  "infos",
  "mail",
  "mairie",
  "office",
  "paie",
  "recrutement",
  "rh",
  "secretariat",
  "service",
  "support",
]);

/** `contact@`, `rh@`, `compta.fr@`, `contact-paris@` : le premier mot décide, sans `+étiquette`. */
export function estBoitePartagee(email: string): boolean {
  const local = email.trim().toLowerCase().split("@")[0]?.split("+")[0] ?? "";
  return BOITES_PARTAGEES.has(local.split(/[._-]/)[0] ?? "");
}

/** L'empreinte de la liste affichée : qui, avec quel rôle. L'ordre d'affichage n'y change rien. */
export function empreinteDeLaListe(
  membres: readonly { readonly id: string; readonly role: string }[],
): string {
  const lignes = membres.map((m) => `${m.id}:${m.role}`).sort();
  return createHash("sha256").update(lignes.join("\n")).digest("hex");
}
