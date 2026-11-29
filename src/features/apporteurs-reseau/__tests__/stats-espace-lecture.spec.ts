// Lecture cloisonnée des statistiques de l'espace apporteur : Prisma simulé, aucune base.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

interface Appel {
  modele: "presentation" | "reservation" | "commission";
  methode: "findMany" | "findFirst";
  args: Record<string, unknown>;
}

const h = vi.hoisted(() => ({
  appels: [] as Appel[],
  pres: [] as unknown[],
  reservations: [] as unknown[],
  commissions: [] as unknown[],
  resaErreur: null as unknown,
  prochain: null as unknown,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    presentationEntreprise: {
      findMany: async (args: Record<string, unknown>) => {
        h.appels.push({ modele: "presentation", methode: "findMany", args });
        return h.pres;
      },
    },
    presentationReservation: {
      findMany: async (args: Record<string, unknown>) => {
        h.appels.push({ modele: "reservation", methode: "findMany", args });
        if (h.resaErreur) throw h.resaErreur;
        return h.reservations;
      },
      findFirst: async (args: Record<string, unknown>) => {
        h.appels.push({ modele: "reservation", methode: "findFirst", args });
        if (h.resaErreur) throw h.resaErreur;
        return h.prochain;
      },
    },
    commissionApporteur: {
      findMany: async (args: Record<string, unknown>) => {
        h.appels.push({ modele: "commission", methode: "findMany", args });
        return h.commissions;
      },
    },
  },
}));

import { BORNE_STATS, lireProchainRendezVous, lireStatsEspace } from "../stats-espace-lecture";

const A = "aaaaaaaa-0000-4000-8000-000000000001";
const NOW = new Date("2026-11-15T12:00:00Z");

const pres = (id: string) => ({
  id,
  recueAt: new Date("2026-11-01T10:00:00Z"),
  statut: "reservee",
  confirmeeAt: null,
});

const p2021 = () => Object.assign(new Error("table absente"), { code: "P2021" });

const appel = (modele: Appel["modele"], methode: Appel["methode"] = "findMany") =>
  h.appels.find((c) => c.modele === modele && c.methode === methode)!;

const ouDe = (modele: Appel["modele"], methode: Appel["methode"] = "findMany") =>
  appel(modele, methode).args.where as Record<string, unknown>;

beforeEach(() => {
  h.appels = [];
  h.pres = [];
  h.reservations = [];
  h.commissions = [];
  h.resaErreur = null;
  h.prochain = null;
  delete process.env.DATABASE_URL;
});

describe("lireStatsEspace — cloisonnement", () => {
  it("les requêtes portent l'apporteur du dossier ; les réservations, ses seules présentations", async () => {
    h.pres = [pres("p1")];
    await lireStatsEspace(A, NOW, 3);

    expect(ouDe("presentation")).toMatchObject({ apporteurId: A });
    expect(ouDe("commission")).toMatchObject({ apporteurId: A });
    // Pas de colonne apporteur sur la réservation : provenance prouvée par les ids lus ci-dessus.
    expect(ouDe("reservation")).toEqual({ presentationId: { in: ["p1"] } });
  });

  it("base factice (stub.invalid) : vue vide sans aucune requête", async () => {
    process.env.DATABASE_URL = "postgresql://stub:stub@stub.invalid:5432/stub";
    const v = await lireStatsEspace(A, NOW, 3);
    expect(h.appels).toHaveLength(0);
    expect(v.vide).toBe(true);
    expect(v.mois).toHaveLength(3);
    expect(v.entonnoir).toEqual({ declarees: 0, validees: 0, reglees: 0, versees: 0 });
  });

  it("P2021 sur les réservations : liste vide, la vue reste lisible", async () => {
    h.pres = [pres("p1")];
    h.resaErreur = p2021();
    const v = await lireStatsEspace(A, NOW, 3);
    expect(v.entonnoir).toEqual({ declarees: 1, validees: 0, reglees: 0, versees: 0 });
  });

  it("toute autre erreur de réservation remonte", async () => {
    h.pres = [pres("p1")];
    h.resaErreur = new Error("autre");
    await expect(lireStatsEspace(A, NOW, 3)).rejects.toThrow("autre");
  });

  it("ids vide : aucune requête de réservations", async () => {
    await lireStatsEspace(A, NOW, 3);
    expect(h.appels.some((c) => c.modele === "reservation")).toBe(false);
  });
});

describe("lireStatsEspace — borne de lecture", () => {
  it("1000 lignes : tronque = false", async () => {
    h.pres = Array.from({ length: BORNE_STATS }, (_, i) => pres(`p${i}`));
    const v = await lireStatsEspace(A, NOW, 3);
    expect(v.tronque).toBe(false);
    expect(v.entonnoir.declarees).toBe(BORNE_STATS);
  });

  it("1001 lignes : tronque = true et coupé à 1000", async () => {
    h.pres = Array.from({ length: BORNE_STATS + 1 }, (_, i) => pres(`p${i}`));
    const v = await lireStatsEspace(A, NOW, 3);
    expect(v.tronque).toBe(true);
    expect(v.entonnoir.declarees).toBe(BORNE_STATS);
    const ids = ouDe("reservation").presentationId as { in: string[] };
    expect(ids.in).toHaveLength(BORNE_STATS);
  });

  it("take = BORNE_STATS + 1 sur les présentations et les commissions", async () => {
    await lireStatsEspace(A, NOW, 3);
    expect(appel("presentation").args.take).toBe(BORNE_STATS + 1);
    expect(appel("commission").args.take).toBe(BORNE_STATS + 1);
  });
});

describe("lireProchainRendezVous", () => {
  it("cas nominal : le prochain rendez-vous futur d'une présentation à lui", async () => {
    const le = new Date("2026-12-01T09:00:00Z");
    h.pres = [{ id: "p1", denomination: "Alpha" }];
    h.prochain = { presentationId: "p1", rendezVousAt: le };

    await expect(lireProchainRendezVous(A, NOW)).resolves.toEqual({
      denomination: "Alpha",
      le,
    });

    expect(ouDe("presentation")).toMatchObject({ apporteurId: A });
    expect(appel("presentation").args.orderBy).toEqual({ recueAt: "desc" });
    // Liste complète : pas de sous-ensemble arbitraire.
    expect(appel("presentation").args.take).toBeUndefined();
    expect(ouDe("reservation", "findFirst")).toMatchObject({
      presentationId: { in: ["p1"] },
      rendezVousAt: { gt: NOW },
      valideeAt: null,
      echueAt: null,
    });
    expect(appel("reservation", "findFirst").args.orderBy).toEqual({ rendezVousAt: "asc" });
  });

  it("aucune réservation future : null", async () => {
    h.pres = [{ id: "p1", denomination: "Alpha" }];
    h.prochain = null;
    await expect(lireProchainRendezVous(A, NOW)).resolves.toBeNull();
  });

  it("P2021 : null, la page reste lisible", async () => {
    h.pres = [{ id: "p1", denomination: "Alpha" }];
    h.resaErreur = p2021();
    await expect(lireProchainRendezVous(A, NOW)).resolves.toBeNull();
  });

  it("aucune présentation : null sans requête de réservation", async () => {
    await expect(lireProchainRendezVous(A, NOW)).resolves.toBeNull();
    expect(h.appels.some((c) => c.modele === "reservation")).toBe(false);
  });
});
