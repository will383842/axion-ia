import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { teamMember, apporteurReseau } = vi.hoisted(() => ({
  teamMember: { findMany: vi.fn() },
  apporteurReseau: { findMany: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: { teamMember, apporteurReseau } }));

import { STATUTS_PARCOURS_PROVISOIRE } from "@/features/apporteurs-reseau/page-provisoire-regles";
import { lireNouveauxArrivants } from "../collaborateurs";
import {
  JOURS_NOUVEL_ARRIVANT,
  MENTION_NOUVEL_ARRIVANT,
  debutFenetreNouvelArrivant,
  estNouvelArrivant,
} from "../nouvel-arrivant";

const MAINTENANT = new Date("2026-12-16T10:00:00Z");
const ilYA = (jours: number) => new Date(MAINTENANT.getTime() - jours * 24 * 3600 * 1000);

describe("règle unique du nouvel arrivant", () => {
  it("la fenêtre est de 60 jours", () => {
    expect(JOURS_NOUVEL_ARRIVANT).toBe(60);
    expect(debutFenetreNouvelArrivant(MAINTENANT)).toEqual(ilYA(60));
  });

  it("moins de 60 jours : oui ; 60 jours pile ou plus : non", () => {
    expect(estNouvelArrivant(ilYA(0), MAINTENANT)).toBe(true);
    expect(estNouvelArrivant(ilYA(59), MAINTENANT)).toBe(true);
    expect(estNouvelArrivant(ilYA(60), MAINTENANT)).toBe(false);
    expect(estNouvelArrivant(ilYA(200), MAINTENANT)).toBe(false);
  });

  it("sans date, date invalide ou date future : non (jamais de date inventée)", () => {
    expect(estNouvelArrivant(null, MAINTENANT)).toBe(false);
    expect(estNouvelArrivant(undefined, MAINTENANT)).toBe(false);
    expect(estNouvelArrivant(new Date("n'importe quoi"), MAINTENANT)).toBe(false);
    expect(estNouvelArrivant(ilYA(-1), MAINTENANT)).toBe(false);
  });

  it("la mention publique est celle de la décision", () => {
    expect(MENTION_NOUVEL_ARRIVANT).toBe("Vient de rejoindre Axion-IA.com");
  });
});

describe("lireNouveauxArrivants (calcul serveur)", () => {
  const URL_AVANT = process.env["DATABASE_URL"];
  beforeEach(() => {
    vi.clearAllMocks();
    process.env["DATABASE_URL"] = "postgresql://u:p@db.example:5432/x";
  });
  afterEach(() => {
    process.env["DATABASE_URL"] = URL_AVANT;
  });

  it("base stub : ensemble vide sans appeler Prisma", async () => {
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect((await lireNouveauxArrivants(["camille"], MAINTENANT)).size).toBe(0);
    expect(teamMember.findMany).not.toHaveBeenCalled();
  });

  it("aucun slug : aucune requête", async () => {
    expect((await lireNouveauxArrivants([], MAINTENANT)).size).toBe(0);
    expect(teamMember.findMany).not.toHaveBeenCalled();
  });

  it("deux lectures : fiches publiées (hors effacement) puis dossiers contresignés, ni résiliés ni effacés", async () => {
    teamMember.findMany.mockResolvedValue([
      { slug: "camille", apporteurReseauId: "a1" },
      { slug: "dominique", apporteurReseauId: "a2" },
    ]);
    apporteurReseau.findMany.mockResolvedValue([{ id: "a1", signeParSocieteAt: ilYA(10) }]);
    const r = await lireNouveauxArrivants(["camille", "dominique"], MAINTENANT);
    expect([...r]).toEqual(["camille"]);
    expect(teamMember.findMany).toHaveBeenCalledWith({
      where: {
        slug: { in: ["camille", "dominique"] },
        apporteurReseauId: { not: null },
        status: { in: ["publie", ...STATUTS_PARCOURS_PROVISOIRE] },
        erasureRequestedAt: null,
      },
      select: { slug: true, apporteurReseauId: true },
    });
    expect(apporteurReseau.findMany).toHaveBeenCalledWith({
      where: {
        id: { in: ["a1", "a2"] },
        statut: "signe",
        resilieAt: null,
        effaceLe: null,
        signeParSocieteAt: { gt: ilYA(60) },
      },
      select: { id: true, signeParSocieteAt: true },
    });
  });

  it("une date trop ancienne renvoyée malgré tout par la base est écartée", async () => {
    teamMember.findMany.mockResolvedValue([{ slug: "camille", apporteurReseauId: "a1" }]);
    apporteurReseau.findMany.mockResolvedValue([{ id: "a1", signeParSocieteAt: ilYA(90) }]);
    expect((await lireNouveauxArrivants(["camille"], MAINTENANT)).size).toBe(0);
  });

  it("fiches sans dossier : un seul appel, rien", async () => {
    teamMember.findMany.mockResolvedValue([]);
    expect((await lireNouveauxArrivants(["x"], MAINTENANT)).size).toBe(0);
    expect(apporteurReseau.findMany).not.toHaveBeenCalled();
  });

  it("fiche à page provisoire : couverte, sans effacement ni demande d'effacement", async () => {
    teamMember.findMany.mockResolvedValue([{ slug: "camille", apporteurReseauId: "a1" }]);
    apporteurReseau.findMany.mockResolvedValue([{ id: "a1", signeParSocieteAt: ilYA(10) }]);
    expect([...(await lireNouveauxArrivants(["camille"], MAINTENANT))]).toEqual(["camille"]);
    const where = teamMember.findMany.mock.calls[0]![0].where;
    for (const s of ["provisoire", "en_apercu", "en_preparation", "a_valider"])
      expect(where.status.in).toContain(s);
    expect(where.erasureRequestedAt).toBeNull();
    expect(apporteurReseau.findMany.mock.calls[0]![0].where.effaceLe).toBeNull();
  });

  it("provisoire : 59 jours oui, 60 jours non", async () => {
    teamMember.findMany.mockResolvedValue([
      { slug: "a", apporteurReseauId: "a1" },
      { slug: "b", apporteurReseauId: "a2" },
    ]);
    apporteurReseau.findMany.mockResolvedValue([
      { id: "a1", signeParSocieteAt: ilYA(59) },
      { id: "a2", signeParSocieteAt: ilYA(60) },
    ]);
    expect([...(await lireNouveauxArrivants(["a", "b"], MAINTENANT))]).toEqual(["a"]);
  });
});
