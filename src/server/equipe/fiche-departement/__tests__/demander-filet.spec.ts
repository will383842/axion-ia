// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/queue/queues", () => ({ equipeTextesQueue: null }));

import { demanderFicheDepartement, idTacheFiche } from "../demander";
import { DEPARTEMENTS_PAR_PASSAGE, demanderFichesManquantes } from "../filet";
import type { FicheDepartement } from "../schema";

describe("demanderFicheDepartement", () => {
  it("une tâche, identifiant sans deux-points, jobs retirés à la fin", async () => {
    const add = vi.fn(async () => undefined);
    const r = await demanderFicheDepartement("2A", {
      queue: { add } as never,
      actif: async () => true,
    });
    expect(r).toEqual({ ok: true });
    expect(add).toHaveBeenCalledWith(
      "fiche_departement",
      { tache: "fiche_departement", codeDepartement: "2A" },
      { jobId: "fiche-departement-2a", removeOnComplete: true, removeOnFail: true },
    );
    expect(idTacheFiche("2A")).not.toContain(":");
  });

  it("ne lève jamais : file en panne, file absente, interrupteur éteint, code inconnu", async () => {
    const panne = {
      add: vi.fn(async () => {
        throw new Error("redis HS");
      }),
    };
    expect(
      await demanderFicheDepartement("38", { queue: panne as never, actif: async () => true }),
    ).toEqual({ ok: false, motif: "erreur" });
    expect(await demanderFicheDepartement("38", { queue: null, actif: async () => true })).toEqual({
      ok: false,
      motif: "file_indisponible",
    });
    expect(
      await demanderFicheDepartement("38", { queue: panne as never, actif: async () => false }),
    ).toEqual({ ok: false, motif: "eteint" });
    expect(
      await demanderFicheDepartement("../x", { queue: panne as never, actif: async () => true }),
    ).toEqual({ ok: false, motif: "code_invalide" });
    expect(
      await demanderFicheDepartement("38", {
        actif: async () => {
          throw new Error("base");
        },
      }),
    ).toEqual({ ok: false, motif: "erreur" });
  });
});

describe("demanderFichesManquantes (filet quotidien)", () => {
  const codes = ["01", "02", "03", "04", "05", "06", "07"];
  it("7 à faire = 5 demandés, sans aucun code en dur", async () => {
    const demander = vi.fn(async () => ({ ok: true }));
    const n = await demanderFichesManquantes({
      actif: async () => true,
      codesConcernes: async () => codes,
      lireEtat: async () => null,
      demander,
    });
    expect(n).toBe(DEPARTEMENTS_PAR_PASSAGE);
    expect(demander.mock.calls.map((c) => (c as unknown[])[0])).toEqual(codes.slice(0, 5));
  });

  it("interrupteur éteint = 0 ; panne de lecture = 0", async () => {
    const demander = vi.fn(async () => ({ ok: true }));
    expect(
      await demanderFichesManquantes({
        actif: async () => false,
        codesConcernes: async () => codes,
        demander,
      }),
    ).toBe(0);
    expect(
      await demanderFichesManquantes({
        actif: async () => true,
        codesConcernes: async () => {
          throw new Error("x");
        },
        demander,
      }),
    ).toBe(0);
    expect(demander).not.toHaveBeenCalled();
  });

  it("saute publiées, archivées, épuisées ; ne compte pas une demande refusée", async () => {
    const f = (essais: number): FicheDepartement => ({
      version: 1,
      code: "01",
      secteurs: [],
      metiers: [],
      villes: [],
      chiffres: [],
      controle: { le: "2026-12-01T00:00:00.000Z", essais, prochainEssaiLe: null, motifs: [] },
    });
    const lireEtat = async (c: string) =>
      c === "01"
        ? { statut: "published" as const, fiche: f(1) }
        : c === "02"
          ? { statut: "archived" as const, fiche: null }
          : c === "03"
            ? { statut: "draft" as const, fiche: f(3) }
            : null;
    const demander = vi.fn(async (c: string) => ({ ok: c !== "04" }));
    const n = await demanderFichesManquantes({
      actif: async () => true,
      codesConcernes: async () => codes,
      lireEtat,
      demander,
    });
    expect(demander.mock.calls.map((c) => (c as unknown[])[0])).toEqual(["04", "05", "06", "07"]);
    expect(n).toBe(3);
  });
});
