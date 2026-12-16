// Une réservation née d'une demande de page dont la priorité est dépassée SANS geste ne retient plus l'entreprise,
// sans tâche planifiée : elle est écartée à la lecture (`presentationOccupe`, `lireAutresOccupants`).
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  demandes: vi.fn(),
  gestes: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: { findMany: (...a: unknown[]) => h.demandes(...a) },
    teamMemberSuivi: { findMany: (...a: unknown[]) => h.gestes(...a) },
  },
}));
vi.mock("../etablissement-presentation", () => ({
  lireEtablissements: async (ids: string[]) =>
    new Map(ids.map((i) => [i, { siret: null, entreprise: true, exclus: [] }])),
  memePerimetre: () => true,
}));
vi.mock("../reservation-presentation", () => ({
  lireReservations: async () => new Map(),
  tableAbsente: () => false,
}));

import { NOTE_ORIGINE_DEMANDE_PAGE } from "../affectation-demande-regles";
import { lireAutresOccupants } from "../occupation";
import { presentationOccupe } from "../regle-attribution";

const RECUE = new Date("2026-12-14T09:00:00Z"); // lundi 9 h : priorité jusqu'à 14 h (4 h ouvrées)
const APRES = new Date("2026-12-16T09:00:00Z");

function db(actives: unknown[]) {
  return {
    teamMemberDemande: { findMany: (...a: unknown[]) => h.demandes(...a) },
    teamMemberSuivi: { findMany: (...a: unknown[]) => h.gestes(...a) },
    presentationEntreprise: {
      findMany: vi.fn(async (a: { where: { statut: unknown } }) =>
        typeof a.where.statut === "object" ? actives : [],
      ),
    },
  } as never;
}
const ligne = (note: string | null) => ({
  id: "p1",
  apporteurId: "autre",
  statut: "reservee",
  contactEnvoyeAt: null,
  recueAt: RECUE,
  protegeeJusquAt: null,
  note,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.demandes.mockResolvedValue([{ id: "d1", presentationId: "p1", creeAt: RECUE }]);
  h.gestes.mockResolvedValue([]);
});

describe("presentationOccupe : priorité dépassée sans geste", () => {
  it("la réservation signalée n'occupe plus ; sans le signal, elle occupe", () => {
    const p = { statut: "reservee", protegeeJusquAt: null };
    expect(presentationOccupe(p, APRES)).toBe(true);
    expect(presentationOccupe({ ...p, prioriteDepasseeSansGeste: true }, APRES)).toBe(false);
  });
});

describe("lireAutresOccupants : écarte les demandes de page dont la priorité est dépassée sans geste", () => {
  it("priorité dépassée, aucun geste : signalée", async () => {
    const { autres } = await lireAutresOccupants(db([ligne(NOTE_ORIGINE_DEMANDE_PAGE)]), {
      siren: "732829320",
      maintenant: APRES,
    });
    expect(autres[0]?.prioriteDepasseeSansGeste).toBe(true);
    expect(presentationOccupe(autres[0]!, APRES)).toBe(false);
  });

  it("priorité encore en cours : occupe", async () => {
    const { autres } = await lireAutresOccupants(db([ligne(NOTE_ORIGINE_DEMANDE_PAGE)]), {
      siren: "732829320",
      maintenant: new Date("2026-12-14T11:00:00Z"),
    });
    expect(autres[0]?.prioriteDepasseeSansGeste).toBeUndefined();
  });

  it("geste « pas joint » dans la priorité : la personne garde l'entreprise, elle occupe", async () => {
    h.gestes.mockResolvedValue([
      { demandeId: "d1", geste: "pas_joint", gesteAt: new Date("2026-12-14T10:00:00Z") },
    ]);
    const { autres } = await lireAutresOccupants(db([ligne(NOTE_ORIGINE_DEMANDE_PAGE)]), {
      siren: "732829320",
      maintenant: APRES,
    });
    expect(autres[0]?.prioriteDepasseeSansGeste).toBeUndefined();
  });

  it("geste « prévu » seulement, ou geste APRÈS la priorité : ne garde rien", async () => {
    h.gestes.mockResolvedValue([
      { demandeId: "d1", geste: "prevu", gesteAt: new Date("2026-12-14T10:00:00Z") },
      { demandeId: "d1", geste: "joint", gesteAt: new Date("2026-12-15T10:00:00Z") },
    ]);
    const { autres } = await lireAutresOccupants(db([ligne(NOTE_ORIGINE_DEMANDE_PAGE)]), {
      siren: "732829320",
      maintenant: APRES,
    });
    expect(autres[0]?.prioriteDepasseeSansGeste).toBe(true);
  });

  it("une réservation d'un autre ORIGINE (déclaration, affectation forcée) n'est jamais écartée", async () => {
    const { autres } = await lireAutresOccupants(db([ligne("Affectation par l'administrateur")]), {
      siren: "732829320",
      maintenant: APRES,
    });
    expect(autres[0]?.prioriteDepasseeSansGeste).toBeUndefined();
    expect(h.demandes).not.toHaveBeenCalled();
  });

  it("lecture en panne : l'entreprise reste occupée", async () => {
    h.demandes.mockRejectedValue(new Error("db"));
    const { autres } = await lireAutresOccupants(db([ligne(NOTE_ORIGINE_DEMANDE_PAGE)]), {
      siren: "732829320",
      maintenant: APRES,
    });
    expect(autres[0]?.prioriteDepasseeSansGeste).toBeUndefined();
  });
});
