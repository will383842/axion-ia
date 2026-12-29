// « Commande signée » et « Contrat signé » disent la date du virement du contrat de CETTE personne :
// 30 jours, ou le 10 du mois qui suit. Dans le doute, les deux cas ; jamais une date fausse.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ fiches: vi.fn(), avenants: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { apporteurReseau: { findMany: m.fiches } } }));
vi.mock("../avenant/depot", () => ({ lireAvenantsEnregistres: m.avenants }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { phraseVirement, PHRASE_VIREMENT } from "@/lib/email/templates/apporteur-demarrage";
import { auDixPourEmail } from "../echeance-contrat";

const JOUR = new Date("2027-01-20T10:00:00Z");
const contrat = (version: string) =>
  m.fiches.mockResolvedValue([{ id: "a", signatureApporteur: { version } }]);
const phrase = async () => phraseVirement((await auDixPourEmail("a", JOUR)).auDix);

describe("date du virement dans les e-mails", () => {
  beforeEach(() => m.avenants.mockResolvedValue(new Map()));

  it("contrat 2.11 : 30 jours, sans parler d'une autre règle", async () => {
    contrat("2.11");
    expect(await phrase()).toBe(PHRASE_VIREMENT.trenteJours);
  });

  it("contrat 2.13 : le 10 du mois qui suit", async () => {
    contrat("2.13");
    expect(await phrase()).toBe(PHRASE_VIREMENT.dixDuMois);
  });

  it("version du contrat illisible ou absente : les deux cas", async () => {
    for (const signatureApporteur of [null, {}, { version: "x" }]) {
      m.fiches.mockResolvedValue([{ id: "a", signatureApporteur }]);
      expect(await phrase()).toBe(PHRASE_VIREMENT.selonContrat);
    }
  });

  it("contrat 2.11 et avenant n° 4 : les deux cas le mois de sa prise d'effet, le 10 ensuite", async () => {
    contrat("2.11");
    const avenant = (enregistreAt: string) =>
      m.avenants.mockResolvedValue(
        new Map([
          [
            "a",
            [{ statut: "enregistre", versionCible: "2.13", enregistreAt: new Date(enregistreAt) }],
          ],
        ]),
      );
    avenant("2027-01-08T10:00:00Z");
    expect(await phrase()).toBe(PHRASE_VIREMENT.selonContrat);
    avenant("2026-12-30T10:00:00Z");
    expect(await phrase()).toBe(PHRASE_VIREMENT.dixDuMois);
  });

  it("lecture en échec : les deux cas, et l'e-mail part quand même", async () => {
    m.fiches.mockRejectedValue(new Error("base"));
    expect(await phrase()).toBe(PHRASE_VIREMENT.selonContrat);
  });
});
