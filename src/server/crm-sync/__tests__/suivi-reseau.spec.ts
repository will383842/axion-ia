/**
 * Fiche CRM6 — état de l'arrivée d'un apporteur dans le CRM : la règle, ses lectures, ses compteurs.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  findUnique: vi.fn(),
  findMany: vi.fn(),
  apporteurs: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    crmReseauSynchro: { findUnique: d.findUnique, findMany: d.findMany },
    apporteurReseau: { findMany: d.apporteurs },
  },
}));

import { compterSuiviReseau, etatSuivi, lireSuiviReseau } from "../suivi-reseau";

const T = (jour: number, ms = 0) => new Date(Date.UTC(2026, 11, jour, 10, 0, 0, ms));
const ligne = (x: Partial<Parameters<typeof etatSuivi>[0] & object> = {}) => ({
  acquitteLe: null,
  empreinteRefusee: null,
  refuseLe: null,
  dernierEssaiLe: null,
  dernierCode: null,
  ...x,
});

function allumer() {
  vi.stubEnv("CRM_SYNC_ENABLED", "true");
  vi.stubEnv("CRM_SYNC_RESEAU_ENABLED", "true");
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("etatSuivi", () => {
  it("pas de ligne : envoi en attente, sans date", () => {
    expect(etatSuivi(null)).toEqual({ etat: "en_attente", dernierEssaiLe: null });
  });

  it("jamais acquittée ni refusée : en attente, avec la date du dernier essai", () => {
    expect(etatSuivi(ligne({ dernierEssaiLe: T(3) }))).toEqual({
      etat: "en_attente",
      dernierEssaiLe: T(3),
    });
  });

  it("empreinte et date de refus : refusé, même après un succès et un essai plus récent", () => {
    const l = ligne({
      acquitteLe: T(1),
      empreinteRefusee: "a",
      refuseLe: T(2),
      dernierEssaiLe: T(3),
    });
    expect(etatSuivi(l)).toEqual({ etat: "refuse", refuseLe: T(2) });
  });

  it("jamais acquittée mais refusée : refusé, pas en attente", () => {
    expect(etatSuivi(ligne({ empreinteRefusee: "a", refuseLe: T(2) })).etat).toBe("refuse");
  });

  it.each([
    ["sans accusé", null],
    ["avec un accusé antérieur", T(1)],
  ])("envoi ignoré par le CRM, %s : à part, pas refusé", (_cas, acquitteLe) => {
    const l = ligne({
      acquitteLe,
      empreinteRefusee: "a",
      refuseLe: T(2),
      dernierCode: "200_ignore",
    });
    expect(etatSuivi(l)).toEqual({ etat: "ignore", ignoreLe: T(2) });
  });

  it("une moitié de refus ne compte pas", () => {
    expect(etatSuivi(ligne({ acquitteLe: T(2), refuseLe: T(3) })).etat).toBe("synchronise");
    expect(etatSuivi(ligne({ acquitteLe: T(2), empreinteRefusee: "a" })).etat).toBe("synchronise");
  });

  it("essai postérieur au dernier succès : échec, la date du succès est gardée", () => {
    expect(etatSuivi(ligne({ acquitteLe: T(2), dernierEssaiLe: T(3) }))).toEqual({
      etat: "dernier_essai_echoue",
      dernierSuccesLe: T(2),
      dernierEssaiLe: T(3),
    });
  });

  it.each([
    ["avant l'acquittement", T(2), T(2, 5)],
    ["à la même milliseconde", T(2), T(2)],
  ])("essai %s (un succès) : synchronisé", (_nom, essai, acquitte) => {
    expect(etatSuivi(ligne({ dernierEssaiLe: essai, acquitteLe: acquitte }))).toEqual({
      etat: "synchronise",
      acquitteLe: acquitte,
    });
  });
});

describe("lireSuiviReseau", () => {
  it.each([
    ["rien d'allumé", undefined, undefined],
    ["canal réseau éteint", "true", undefined],
    ["drapeau maître éteint", undefined, "true"],
  ])("%s : null, aucune lecture", async (_nom, maitre, reseau) => {
    vi.stubEnv("CRM_SYNC_ENABLED", maitre ?? "");
    vi.stubEnv("CRM_SYNC_RESEAU_ENABLED", reseau ?? "");
    expect(await lireSuiviReseau("a1")).toBeNull();
    expect(d.findUnique).not.toHaveBeenCalled();
  });

  it("allumé : select explicite sur la ligne de l'apporteur", async () => {
    allumer();
    d.findUnique.mockResolvedValue(ligne({ acquitteLe: T(2) }));
    expect(await lireSuiviReseau("a1")).toEqual({ etat: "synchronise", acquitteLe: T(2) });
    expect(d.findUnique).toHaveBeenCalledWith({
      where: { apporteurId: "a1" },
      select: {
        acquitteLe: true,
        empreinteRefusee: true,
        refuseLe: true,
        dernierEssaiLe: true,
        dernierCode: true,
      },
    });
  });

  it.each(["P2021", "P1001", undefined])(
    "erreur %s : non disponible, ne lève pas",
    async (code) => {
      allumer();
      d.findUnique.mockRejectedValue(Object.assign(new Error("panne"), { code }));
      expect(await lireSuiviReseau("a1")).toEqual({ etat: "non_disponible" });
    },
  );
});

describe("compterSuiviReseau", () => {
  it("éteint : null, aucune lecture", async () => {
    expect(await compterSuiviReseau()).toBeNull();
    expect(d.apporteurs).not.toHaveBeenCalled();
    expect(d.findMany).not.toHaveBeenCalled();
  });

  it("que des nombres, sur les seuls contresignés (un retiré n'entre pas)", async () => {
    allumer();
    vi.useFakeTimers({ now: T(20) });
    d.apporteurs.mockResolvedValue(
      ["recu", "vieux", "refus", "rien", "ignore", "essai"].map((id) => ({
        id,
        siren: null,
        nom: "Alex",
        email: "alex@exemple.invalid",
        // Un dossier d'essai n'est jamais envoyé : il ne compte ni contresigné ni « jamais reçu ».
        noteInterne: id === "essai" ? "ESSAI recette 28/12 : dossier d'essai" : null,
      })),
    );
    const lignes = [
      { apporteurId: "recu", ...ligne({ acquitteLe: T(19) }) },
      { apporteurId: "vieux", ...ligne({ acquitteLe: T(11) }) },
      { apporteurId: "refus", ...ligne({ empreinteRefusee: "a", refuseLe: T(19) }) },
      {
        apporteurId: "ignore",
        ...ligne({ empreinteRefusee: "a", refuseLe: T(19), dernierCode: "200_ignore" }),
      },
      // Retiré du réseau : acquitté, mais plus contresigné au sens de l'envoi.
      { apporteurId: "retire", ...ligne({ acquitteLe: T(1) }) },
    ];
    d.findMany.mockImplementation(async ({ where }) =>
      lignes.filter((l) => where.apporteurId.in.includes(l.apporteurId)),
    );
    expect(await compterSuiviReseau()).toEqual({
      contresignes: 5,
      recus: 2,
      refuses: 1,
      ignores: 1,
      jamaisRecus: 2,
      recusAnciens: 1,
      essaisEcartes: 1,
    });
    // Même filtre que `preparer()` dans `reseau-apporteur.ts`.
    expect(d.apporteurs.mock.calls[0]![0]).toMatchObject({
      where: {
        signeParSocieteAt: { not: null },
        contratSigneCle: { not: null },
        statut: { in: ["signe", "resilie"] },
      },
      select: { id: true },
    });
  });

  it.each(["P2021", "P1001"])("erreur %s : non disponible, ne lève pas", async (code) => {
    allumer();
    d.apporteurs.mockResolvedValue([{ id: "a" }]);
    d.findMany.mockRejectedValue(Object.assign(new Error("panne"), { code }));
    expect(await compterSuiviReseau()).toBe("non_disponible");
  });
});
