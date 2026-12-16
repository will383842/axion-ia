// Affectation AUTOMATIQUE nouvelle : refusée pendant un préavis ouvert et après le retrait de l'accord à la page
// provisoire (D9). L'affectation par l'administrateur, elle, reste permise en préavis (art. 11.1 bis).
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  apporteur: vi.fn(),
  resiliation: vi.fn(),
  accord: vi.fn(),
  retrait: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique: (...a: unknown[]) => h.apporteur(...a) },
    apporteurResiliation: { findUnique: (...a: unknown[]) => h.resiliation(...a) },
    apporteurPageProvisoireAccord: { findUnique: (...a: unknown[]) => h.accord(...a) },
  },
}));
vi.mock("../retrait", () => ({ retraitDe: (...a: unknown[]) => h.retrait(...a) }));
vi.mock("../occupation", () => ({}));
vi.mock("../annuaire", () => ({}));
vi.mock("../etablissement-presentation", () => ({}));
vi.mock("../attribution-annonce", () => ({}));
vi.mock("../avenant/depot", () => ({}));
vi.mock("../interrupteur-rendez-vous", () => ({}));
vi.mock("../regle-attribution", () => ({}));
vi.mock("../reservation-presentation", () => ({}));
vi.mock("../serialisation", () => ({}));
vi.mock("@/server/equipe/interrupteurs", () => ({}));

import { collaborateurAffectable } from "../affectation-forcee";

const NOW = new Date("2026-12-16T10:00:00Z");
const PREAVIS = { effetLe: new Date("2027-01-15T00:00:00Z"), executeeAt: null };

beforeEach(() => {
  vi.clearAllMocks();
  h.apporteur.mockResolvedValue({ statut: "signe", signatureApporteur: {} });
  h.retrait.mockResolvedValue(null);
  h.resiliation.mockResolvedValue(null);
  h.accord.mockResolvedValue(null);
});

describe("collaborateurAffectable", () => {
  it("préavis ouvert : permis pour l'administrateur, refusé pour une NOUVELLE affectation automatique", async () => {
    h.resiliation.mockResolvedValue(PREAVIS);
    expect(await collaborateurAffectable("a1", NOW)).not.toBeNull();
    expect(await collaborateurAffectable("a1", NOW, { nouvelleAffectationAuto: true })).toBeNull();
  });

  it("accord à la page provisoire retiré : refusé pour l'automatique seulement", async () => {
    h.accord.mockResolvedValue({ retireAt: new Date("2026-12-10T00:00:00Z") });
    expect(await collaborateurAffectable("a1", NOW)).not.toBeNull();
    expect(await collaborateurAffectable("a1", NOW, { nouvelleAffectationAuto: true })).toBeNull();
  });

  it("accord en vigueur, aucun préavis : affectable", async () => {
    h.accord.mockResolvedValue({ retireAt: null });
    expect(
      await collaborateurAffectable("a1", NOW, { nouvelleAffectationAuto: true }),
    ).not.toBeNull();
  });

  it("table de l'accord absente (P2021) : affectable", async () => {
    h.accord.mockRejectedValue(Object.assign(new Error("x"), { code: "P2021" }));
    expect(
      await collaborateurAffectable("a1", NOW, { nouvelleAffectationAuto: true }),
    ).not.toBeNull();
  });
});
