/** Relevé des e-mails arrêté ou bloqué depuis plus de 3 h : un message, puis un au retour. Décision pure. */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/notifications", () => ({ notify: vi.fn() }));

import { compteRenduVide, type CompteRendu } from "@/features/emails-non-ranges/compte-rendu";
import { deciderSonde, type MemoireSonde } from "../sonde-releve-non-ranges";

const T0 = new Date("2026-12-30T08:00:00Z");
const h = (n: number): Date => new Date(T0.getTime() + n * 3_600_000);
const etat = (passeLe: Date, bloque = false) => ({
  passeLe: passeLe.toISOString(),
  curseur: passeLe.toISOString(),
  complet: true,
  plafond: false,
  bloque,
  illisibles: 0,
  enAttente: 0,
});
const cr = (reception: Date, spam = reception, bloque = false): CompteRendu => ({
  ...compteRenduVide(),
  reception: etat(reception, bloque),
  spam: etat(spam),
});

/** Passe la sonde toutes les heures ; rend les messages et leur heure. */
function jouer(heures: number, lu: (n: number) => CompteRendu, memoire: MemoireSonde = {}) {
  const messages: Array<[number, string]> = [];
  for (let n = 0; n <= heures; n++) {
    const d = deciderSonde(lu(n), memoire, h(n));
    memoire = d.memoire;
    if (d.message) {
      messages.push([n, d.message]);
      // L'envoi a réussi : l'appelant le retient.
      memoire = d.apresEnvoi;
    }
  }
  return messages;
}

describe("sonde du relevé des e-mails non rangés", () => {
  it("relevé à l'heure : aucun message", () => {
    expect(jouer(24, (n) => cr(h(n)))).toEqual([]);
  });

  it("arrêté : un seul message après plus de 3 h, un seul au retour", () => {
    const lu = (n: number) => cr(n < 2 ? h(n) : n < 12 ? h(1) : h(n));
    expect(jouer(20, lu)).toEqual([
      [5, "arret"],
      [12, "retour"],
    ]);
  });

  it("un seul dossier arrêté suffit", () => {
    expect(jouer(10, (n) => cr(h(n), h(Math.min(n, 1))))).toEqual([[5, "arret"]]);
  });

  it("bloqué (passages à l'heure) depuis plus de 3 h : un message", () => {
    const lu = (n: number) => cr(h(n), h(n), n >= 2 && n < 10);
    expect(jouer(14, lu)).toEqual([
      [6, "arret"],
      [10, "retour"],
    ]);
  });

  it("jamais passé : prévenu après 3 h d'attente, pas avant", () => {
    expect(jouer(8, () => compteRenduVide())).toEqual([[4, "arret"]]);
  });

  it("vieux compte rendu à la mise en route : pas de fausse alerte avant 3 h", () => {
    expect(jouer(3, () => cr(h(-100)))).toEqual([]);
    expect(jouer(10, (n) => cr(n < 1 ? h(-100) : h(n)))).toEqual([]);
  });

  it("message non parti : retenté au passage suivant", () => {
    const vieux = cr(h(0));
    const a = deciderSonde(vieux, { observeDepuis: h(0).toISOString() }, h(5));
    expect(a.message).toBe("arret");
    expect(deciderSonde(vieux, a.memoire, h(6)).message).toBe("arret");
  });
});
