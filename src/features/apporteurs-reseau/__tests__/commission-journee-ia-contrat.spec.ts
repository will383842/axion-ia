// I4 : le montant de la Journée IA montré à une personne est celui de SON contrat en vigueur, lu par les fonctions
// du calcul (`grilleDeLaCommande`, `commissionJourneeIaCents`). Contrat illisible ou hors grille : aucun montant.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  signature: null as unknown,
  avenant: null as unknown,
  panne: false,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: vi.fn(async () => {
        if (h.panne) throw new Error("base");
        return { signatureApporteur: h.signature };
      }),
    },
  },
}));
vi.mock("@/features/apporteurs-reseau/avenant/depot", () => ({
  lireAvenantEnregistre: vi.fn(async () => h.avenant),
}));

import { commissionJourneeIaDuContrat } from "../commission-journee-ia-contrat";
import { commissionJourneeIaCents, PRIX_REFERENCE_JOURNEE_IA_CENTS } from "../regles";

const MAINTENANT = new Date("2027-01-02T09:00:00Z");
const DU_CALCUL = commissionJourneeIaCents(PRIX_REFERENCE_JOURNEE_IA_CENTS, 1);
const lire = () => commissionJourneeIaDuContrat("a", MAINTENANT);
const avenant = (jour: string) => ({
  statut: "enregistre",
  versionCible: "2.8",
  enregistreAt: new Date(`${jour}T09:00:00Z`),
});

beforeEach(() => {
  h.signature = { version: "2.13" };
  h.avenant = null;
  h.panne = false;
});

describe("le montant de la Journée IA selon le contrat en vigueur", () => {
  it("contrat de la grille actuelle : le montant du calcul", async () => {
    expect(await lire()).toEqual({ cents: DU_CALCUL, parAvenant: false });
  });

  it("ancien contrat : hors grille, aucun montant", async () => {
    h.signature = { version: "2.6" };
    expect(await lire()).toBe("hors_grille");
  });

  it("ancien contrat avec avenant en vigueur : le montant, dit « par avenant »", async () => {
    h.signature = { version: "2.6" };
    h.avenant = avenant("2026-12-01");
    expect(await lire()).toEqual({ cents: DU_CALCUL, parAvenant: true });
  });

  it("avenant pas encore en vigueur : rien de changé", async () => {
    h.signature = { version: "2.6" };
    h.avenant = avenant("2027-02-01");
    expect(await lire()).toBe("hors_grille");
  });

  it.each([null, {}, { version: "9.9" }, "2.13"])("signature illisible %o : rien", async (s) => {
    h.signature = s;
    expect(await lire()).toBeNull();
  });

  it("lecture en panne : rien, jamais une erreur", async () => {
    h.panne = true;
    expect(await lire()).toBeNull();
  });
});
