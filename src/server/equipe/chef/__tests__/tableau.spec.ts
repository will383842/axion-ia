import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import {
  calculerTotaux,
  construireLigne,
  lireTableauAgents,
  lireTotauxMois,
  type LigneTableau,
} from "../tableau";

const T0 = new Date("2026-12-10T10:00:00Z");
const apres = (min: number) => new Date(T0.getTime() + min * 60_000);

const LIGNES = [
  {
    memberId: "m1",
    nature: "amelioration",
    origineDemande: "preparation_auto",
    etat: "terminee",
    coutUsd: "0.40",
    creeLe: apres(1),
  },
  {
    memberId: "m1",
    nature: "similarite",
    origineDemande: "preparation_auto",
    etat: "terminee",
    coutUsd: "0",
    creeLe: apres(2),
  },
  {
    memberId: "m1",
    nature: "amelioration",
    origineDemande: "examen",
    etat: "terminee",
    coutUsd: "0.30",
    creeLe: apres(3),
  },
  {
    memberId: "m1",
    nature: "amelioration",
    origineDemande: "chef_cycle",
    etat: "terminee",
    coutUsd: "0.20",
    creeLe: apres(4),
  },
  // Avant cette préparation : ne compte pas.
  {
    memberId: "m1",
    nature: "amelioration",
    origineDemande: "preparation_auto",
    etat: "terminee",
    coutUsd: "9",
    creeLe: apres(-60),
  },
];

describe("construireLigne (lot 12)", () => {
  const base = {
    memberId: "m1",
    lignes: LIGNES,
    examens: [
      { etat: "termine", verdict: "a_refaire", creeLe: apres(3) },
      { etat: "termine", verdict: "prete", creeLe: apres(5) },
    ],
    cycles: 1,
    publiee: false,
  };

  it("les étapes dans l'ordre, les cycles, le coût de CETTE préparation seulement", () => {
    const l = construireLigne({ ...base, chef: { motif: "prete", etat: "terminee", creeLe: T0 } });
    expect(l.etapes.map((e) => e.etape)).toEqual([
      "analyse",
      "redaction",
      "anti_doublon",
      "examen",
      "decision",
    ]);
    expect(Object.fromEntries(l.etapes.map((e) => [e.etape, e.etat]))).toEqual({
      analyse: "absente",
      redaction: "fait",
      anti_doublon: "fait",
      examen: "fait",
      decision: "fait",
    });
    expect(l.cycles).toBe(1);
    expect(l.coutUsd).toBeCloseTo(0.9, 5);
    expect(l.decision).toBe("prete");
    expect(l.cause).toBeNull();
  });

  it("une page bloquée porte sa cause", () => {
    const l = construireLigne({
      ...base,
      chef: { motif: "bloquee_cycles", etat: "terminee", creeLe: T0 },
    });
    expect(l.decision).toBe("bloquee");
    expect(l.cause).toBe("cycles");
  });

  it("publiée par Will : la décision le dit", () => {
    const l = construireLigne({
      ...base,
      publiee: true,
      chef: { motif: "prete", etat: "terminee", creeLe: T0 },
    });
    expect(l.decision).toBe("publiee");
  });

  it("en cours : la décision n'est pas encore faite", () => {
    const l = construireLigne({ ...base, chef: { motif: null, etat: "en_cours", creeLe: T0 } });
    expect(l.decision).toBe("en_cours");
    expect(l.etapes.at(-1)!.etat).toBe("absente");
  });

  it("une étape qui a échoué (repli) est signalée", () => {
    const l = construireLigne({
      ...base,
      lignes: [{ ...LIGNES[0]!, etat: "repli" }],
      chef: { motif: "bloquee_examen", etat: "terminee", creeLe: T0 },
    });
    expect(l.etapes.find((e) => e.etape === "redaction")!.etat).toBe("echec");
  });
});

describe("calculerTotaux (lot 12)", () => {
  it("préparées, bloquées, coût moyen des pages terminées", () => {
    expect(
      calculerTotaux(
        [
          { decision: "prete", coutUsd: 1 },
          { decision: "prete", coutUsd: 2 },
          { decision: "bloquee", coutUsd: 3 },
          { decision: "en_cours", coutUsd: 100 },
        ],
        2,
      ),
    ).toEqual({ preparees: 2, publieesParWill: 2, bloquees: 1, coutMoyenUsd: 2 });
  });
  it("aucune page : pas de moyenne inventée", () => {
    expect(calculerTotaux([], 0).coutMoyenUsd).toBeNull();
  });
});

function fauxDb() {
  const lecture = (rows: unknown[]) => vi.fn(async () => rows);
  const db = {
    teamPageAmelioration: {
      findMany: vi.fn(async (a: { where: { nature?: string } }) =>
        a.where.nature === "chef"
          ? [
              {
                id: "c1",
                memberId: "m1",
                etat: "terminee",
                motif: "prete",
                creeLe: T0,
                termineLe: apres(10),
              },
            ]
          : LIGNES,
      ),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    teamPageExamen: {
      findMany: lecture([{ memberId: "m1", etat: "termine", verdict: "prete", creeLe: apres(5) }]),
      create: vi.fn(),
      update: vi.fn(),
    },
    teamMemberEvent: {
      findMany: vi.fn(async (a: { where: { action: string } }) =>
        a.where.action === "chef_cycle"
          ? [{ memberId: "m1", details: { chef: "c1", cycle: 2, verdict: "prete" } }]
          : [{ memberId: "m1", createdAt: apres(20) }],
      ),
      create: vi.fn(),
    },
    teamMember: {
      findMany: lecture([{ id: "m1", status: "publie" }]),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
  };
  return db;
}

describe("lireTableauAgents / lireTotauxMois (lot 12)", () => {
  it("lecture seule : aucune écriture, et la sortie ne contient aucun nom ni texte", async () => {
    const db = fauxDb();
    const t = await lireTableauAgents(["m1"], db as never);
    const l = t.get("m1") as LigneTableau;
    expect(l.cycles).toBe(2);
    expect(l.decision).toBe("publiee");
    for (const table of Object.values(db)) {
      for (const [nom, fn] of Object.entries(table)) {
        if (["create", "update", "updateMany"].includes(nom)) expect(fn).not.toHaveBeenCalled();
      }
    }
    // Seulement des codes, des libellés fixes et des nombres.
    const cles = new Set<string>();
    JSON.stringify(l, (k, v) => (cles.add(k), v));
    for (const k of cles) expect(k).not.toMatch(/prenom|nom|email|texte|answers/i);
  });

  it("aucune fiche : aucune requête de plus", async () => {
    const db = fauxDb();
    expect((await lireTableauAgents([], db as never)).size).toBe(0);
    expect(db.teamPageAmelioration.findMany).not.toHaveBeenCalled();
  });

  it("total du mois : une page préparée et publiée par Will, coût moyen", async () => {
    const db = fauxDb();
    const t = await lireTotauxMois(new Date("2026-12-20T10:00:00Z"), db as never);
    expect(t.preparees).toBe(1);
    expect(t.publieesParWill).toBe(1);
    expect(t.bloquees).toBe(0);
    expect(t.coutMoyenUsd).toBeCloseTo(0.9, 5);
  });
});
