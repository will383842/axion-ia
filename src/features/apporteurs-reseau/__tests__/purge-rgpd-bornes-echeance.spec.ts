// Lot 39 : la comparaison d'échéance de purge-rgpd.ts, aux bornes (juste avant / pile / juste après).
// Règle lue dans le code : `echeanceAt > maintenant` → on garde ; pile à l'échéance, on purge.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ecritures, fauxPrisma } from "./purge-rgpd-faux-prisma";

const etat = vi.hoisted(() => ({ prisma: null as unknown }));
vi.mock("@/lib/prisma", () => ({
  get prisma() {
    return etat.prisma;
  },
}));
vi.mock("../alerte-interne", () => ({ alerteInterne: vi.fn(async () => true) }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../page-equipe-retrait", () => ({
  retirerPageEquipeDeLApporteur: vi.fn(async () => ({ etat: "aucune_fiche" })),
}));

import { purgerDonneesApporteurs, type ModePurge } from "../purge-rgpd";

// Refusé le 31/01/2026 à 00:00 UTC → échéance le 31/07/2026 à 00:00 UTC (6 mois).
const echeance = new Date("2026-07-31T00:00:00.000Z");

beforeEach(() => {
  etat.prisma = fauxPrisma({
    "apporteurReseau.findMany": [
      {
        id: "a1",
        statut: "refuse",
        refuseAt: new Date("2026-01-31T00:00:00.000Z"),
        resilieAt: null,
        majAt: new Date("2026-01-31T00:00:00.000Z"),
        signeParSocieteAt: null,
      },
    ],
  });
});

async function passer(decalageMs: number, mode: ModePurge) {
  const bilan = await purgerDonneesApporteurs(new Date(echeance.getTime() + decalageMs), mode);
  const p = etat.prisma as ReturnType<typeof fauxPrisma>;
  return { bilan, ecrit: ecritures(p.appels).length > 0 };
}

describe.each(["essai", "appliquer"] as const)("échéance de purge, mode %s", (mode) => {
  it("une milliseconde avant l'échéance : on garde", async () => {
    const { bilan, ecrit } = await passer(-1, mode);
    expect(bilan.purgees).toBe(0);
    expect(bilan.parRegle.refuse_6mois).toBe(0);
    expect(ecrit).toBe(false);
  });
  it("pile à l'échéance : on compte, sans rien écrire", async () => {
    const { bilan, ecrit } = await passer(0, mode);
    expect(bilan.purgees).toBe(1);
    expect(bilan.parRegle.refuse_6mois).toBe(1);
    expect(ecrit).toBe(false);
  });
  it("une milliseconde après l'échéance : on compte, sans rien écrire", async () => {
    const { bilan, ecrit } = await passer(1, mode);
    expect(bilan.purgees).toBe(1);
    expect(ecrit).toBe(false);
  });
});
