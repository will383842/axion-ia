import { describe, expect, it, vi } from "vitest";

import { ONGLETS_GSC, lireEquipe, resumerRapport } from "../equipe";

const base = (rapports: unknown[], lectures: unknown[] = []) => ({
  findMany: vi.fn(async ({ where }: { where: { key: { startsWith: string } } }) =>
    where.key.startsWith === "seo_equipe_rapport:" ? rapports : lectures,
  ),
});

describe("onglets de la Search Console", () => {
  it("liste les 15 onglets, chacun avec un statut", () => {
    expect(ONGLETS_GSC).toHaveLength(15);
    expect(new Set(ONGLETS_GSC.map((o) => o.cle)).size).toBe(15);
    for (const o of ONGLETS_GSC) expect(["couvert", "partiel", "indisponible"]).toContain(o.api);
  });
});

describe("lireEquipe", () => {
  it("sans lecture à la main : « jamais lu », jamais une date inventée", async () => {
    const e = await lireEquipe({ contentGenConfig: base([]) } as never);
    const sup = e!.onglets.find((o) => o.cle === "suppressions")!;
    expect(sup.luLe).toBeNull();
    expect(e!.rapports).toEqual([]);
  });

  it("lecture à la main datée", async () => {
    const e = await lireEquipe({
      contentGenConfig: base(
        [],
        [{ key: "seo_gsc_lecture_manuelle:suppressions", value: { luLe: "2026-12-01" } }],
      ),
    } as never);
    expect(e!.onglets.find((o) => o.cle === "suppressions")!.luLe).toBe("2026-12-01");
  });

  it("base illisible : null (indisponible), pas un tableau vide", async () => {
    const e = await lireEquipe({
      contentGenConfig: { findMany: vi.fn().mockRejectedValue(new Error("x")) },
    } as never);
    expect(e).toBeNull();
  });
});

describe("resumerRapport", () => {
  it("coût absent = null, jamais 0", () => {
    const r = resumerRapport({
      key: "seo_equipe_rapport:2026-S49:routine",
      value: { semaine: "2026-S49", mode: "routine", recuLe: "2026-12-01T05:00:00Z", rapport: {} },
    });
    expect(r!.coutUsd).toBeNull();
  });
  it("semaine écrite par le serveur (S50) acceptée, ancienne forme W50 refusée", () => {
    const v = (semaine: string) =>
      resumerRapport({
        key: "k",
        value: { semaine, mode: "secours", recuLe: "2026-12-08T05:00:00Z", rapport: {} },
      });
    expect(v("2026-S50")).not.toBeNull();
    expect(v("2026-W50")).toBeNull();
  });
  it("coût présent, chantiers comptés", () => {
    const r = resumerRapport({
      key: "k",
      value: {
        semaine: "2026-S49",
        mode: "routine",
        recuLe: "2026-12-01T05:00:00Z",
        rapport: { cout_usd: 1.5, chantiers: [{}, {}] },
      },
    });
    expect(r!.coutUsd).toBe(1.5);
    expect(r!.nbChantiers).toBe(2);
  });
  it("n'expose aucune donnée personnelle : seuls des champs bornés sortent", () => {
    const r = resumerRapport({
      key: "k",
      value: {
        semaine: "2026-S49",
        mode: "routine",
        recuLe: "2026-12-01T05:00:00Z",
        rapport: { auteur: "Jean Dupont", notes: "x" },
      },
    });
    expect(JSON.stringify(r)).not.toContain("Dupont");
  });
  it("valeur mal formée : null", () => {
    expect(resumerRapport({ key: "k", value: 5 })).toBeNull();
  });
});
