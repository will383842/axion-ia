// Faux client de base pour la table `reservations_interdites` : les tests des gardes
// y insèrent leur interdiction (adresse de test en example.com), comme la console le fait.
// À brancher dans le mock de `@/lib/prisma` :
//   interdictionReservation: { findFirst: (a) => fauxInterdictions.findFirst(a) }

import { hashEmailForLookup } from "@/lib/security/email-hash";

import { normaliserEmail } from "../emails-bloques";

export type LigneInterdiction = {
  id: string;
  emailHash: string;
  creeLe: Date;
  leveLe: Date | null;
};

/** Date d'interdiction par défaut : avant toutes les réservations « postérieures » des tests. */
export const INTERDITE_DEPUIS = new Date("2026-12-07T00:00:00.000Z");

export const fauxInterdictions = {
  table: [] as LigneInterdiction[],
  panne: false,
  reinitialiser(): void {
    this.table = [];
    this.panne = false;
  },
  inserer(adresse: string, creeLe: Date = INTERDITE_DEPUIS): LigneInterdiction {
    const ligne: LigneInterdiction = {
      id: `interdiction-${this.table.length + 1}`,
      emailHash: hashEmailForLookup(normaliserEmail(adresse))!,
      creeLe,
      leveLe: null,
    };
    this.table.push(ligne);
    return ligne;
  },
  async findFirst(a: {
    where: { emailHash: string; leveLe: null };
  }): Promise<LigneInterdiction | null> {
    if (this.panne) throw new Error("base indisponible");
    return this.table.find((l) => l.emailHash === a.where.emailHash && l.leveLe === null) ?? null;
  },
};
