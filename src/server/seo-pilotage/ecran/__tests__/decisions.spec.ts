import { describe, expect, it, vi } from "vitest";

import { JOURS_MESURE, lireDecisions } from "../decisions";

const MS = 24 * 3600 * 1000;
const t0 = new Date("2026-12-01T10:00:00Z");

function lecteur(proposees: unknown[], appliquees: unknown[]) {
  const findMany = vi.fn(async (a: { where: { etat: unknown } }) =>
    JSON.stringify(a.where.etat).includes("proposee") ? proposees : appliquees,
  );
  return { seoModification: { findMany } };
}

describe("lireDecisions", () => {
  it("proposition : page, champ, ancien texte, texte proposé, raison", async () => {
    const r = await lireDecisions(
      lecteur(
        [
          {
            id: "p1",
            cibleType: "article",
            cibleId: "a1",
            url: "/fr/blog/x",
            champ: "metaTitle",
            avant: { valeur: "Ancien" },
            apres: { valeur: "Nouveau" },
            raison: "Peu de clics",
            proposeeLe: t0,
          },
        ],
        [],
      ),
    );
    expect(r?.propositions).toEqual([
      {
        id: "p1",
        page: "/fr/blog/x",
        champ: "metaTitle",
        ancien: "Ancien",
        propose: "Nouveau",
        raison: "Peu de clics",
        proposeeLe: "2026-12-01",
      },
    ]);
  });

  it("en mesure : date d'application et échéance à J+28", async () => {
    const r = await lireDecisions(
      lecteur(
        [],
        [
          {
            id: "m1",
            cibleType: "article",
            cibleId: "a1",
            url: null,
            champ: "metaDescription",
            etat: "appliquee",
            appliqueeLe: t0,
          },
        ],
      ),
    );
    expect(JOURS_MESURE).toBe(28);
    expect(r?.enMesure[0]).toMatchObject({
      id: "m1",
      page: "a1",
      appliqueeLe: "2026-12-01",
      echeance: new Date(t0.getTime() + 28 * MS).toISOString().slice(0, 10),
    });
  });

  it("texte absent ou non textuel : chaîne vide, jamais d'erreur", async () => {
    const r = await lireDecisions(
      lecteur(
        [
          {
            id: "p1",
            cibleType: "article",
            cibleId: "a1",
            url: null,
            champ: "metaTitle",
            avant: null,
            apres: { valeur: 3 },
            raison: null,
            proposeeLe: t0,
          },
        ],
        [],
      ),
    );
    expect(r?.propositions[0]).toMatchObject({ ancien: "", propose: "", raison: null });
  });

  it("table illisible : null (« indisponible »), jamais une liste vide", async () => {
    const l = { seoModification: { findMany: vi.fn().mockRejectedValue(new Error("x")) } };
    expect(await lireDecisions(l)).toBeNull();
  });
});

describe("lireDecisions : journal K10-auto", () => {
  it("un retrait du plan n'est pas « en mesure » (ni mesuré, ni annulable ici)", async () => {
    const l = lecteur([], []);
    await lireDecisions(l);
    const appliquees = l.seoModification.findMany.mock.calls[1]![0] as {
      where: Record<string, unknown>;
    };
    expect(appliquees.where["cibleType"]).toEqual({
      notIn: ["plan_du_site", "redirection_301"],
    });
  });
});
