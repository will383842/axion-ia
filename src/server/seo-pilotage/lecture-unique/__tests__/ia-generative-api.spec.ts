import { describe, expect, it } from "vitest";
import { construireIaApi, lireIaApi } from "../ia-generative-api";

const MAINTENANT = new Date("2026-12-23T12:00:00Z");
const jour = (jour: string, impressions: number, total: number | null) => ({
  jour,
  impressions,
  clics: 1,
  totalImpressions: total,
  totalClics: total === null ? null : 2,
  recent: false,
});
const valeur = {
  calculeLe: "2026-12-23T05:00:00Z",
  debut: "2026-11-26",
  fin: "2026-12-23",
  jours: {
    etat: "ok",
    tronque: false,
    lignes: [jour("2026-12-20", 5, 40), jour("2026-12-21", 5, 60)],
  },
  pages: { etat: "ok", tronque: false, lignes: [{ chemin: "/fr/a", impressions: 10, clics: 0 }] },
  requetes: { etat: "indisponible", raison: "Google refuse (400)" },
  requetesFiltrees: 0,
};

describe("lecture du relevé IA générative (API)", () => {
  it("totaux et part dans le total", () => {
    const v = construireIaApi(valeur, MAINTENANT);
    expect(v).toMatchObject({
      etat: "ok",
      perime: false,
      total: { impressions: 10, clics: 2, partImpressions: 10, partClics: 50 },
    });
  });
  it("total inconnu : part nulle, pas zéro", () => {
    const v = construireIaApi(
      { ...valeur, jours: { etat: "ok", tronque: false, lignes: [jour("2026-12-20", 5, null)] } },
      MAINTENANT,
    );
    expect(v).toMatchObject({ total: { partImpressions: null, partClics: null } });
  });
  it("jours indisponibles : aucun total", () => {
    const v = construireIaApi(
      { ...valeur, jours: { etat: "indisponible", raison: "400" } },
      MAINTENANT,
    );
    expect(v).toMatchObject({ etat: "ok", total: null });
  });
  it("jamais relevé : « vide » ; base illisible : null", async () => {
    const base = (f: () => Promise<unknown>) => ({ contentGenConfig: { findUnique: f } }) as never;
    expect(
      await lireIaApi(
        base(async () => null),
        MAINTENANT,
      ),
    ).toEqual({ etat: "vide" });
    expect(
      await lireIaApi(
        base(async () => {
          throw new Error("x");
        }),
        MAINTENANT,
      ),
    ).toBeNull();
  });
});
