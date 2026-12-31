import { describe, expect, it } from "vitest";

import {
  construireProspectsObjectifs,
  lireProspectsObjectifs,
  PAGES_PAR_OBJECTIF,
} from "../prospects-objectifs";

const MAINTENANT = new Date("2026-12-08T10:00:00.000Z");
const ligne = (page: string, objectif: string, n: number, canal: "google" | "bing" = "google") => ({
  page,
  objectif,
  google: canal === "google" ? n : 0,
  bing: canal === "bing" ? n : 0,
  ia: 0,
  direct: 0,
  autres: 0,
  conversions: n,
});
const instantane = (calculeLe: string, objectifs28j: unknown) => ({ calculeLe, objectifs28j });

describe("construireProspectsObjectifs", () => {
  it("totalise par objectif, par canal, et sépare les séries par objectif", () => {
    const r = construireProspectsObjectifs(
      instantane("2026-12-08T04:00:00.000Z", {
        statut: "ok",
        objectifs: ["Rendez-vous", "Choix appel"],
        lignes: [
          ligne("/fr/a", "Rendez-vous", 4),
          ligne("/fr/b", "Rendez-vous", 2, "bing"),
          ligne("/fr/a", "Choix appel", 7),
        ],
        jours: [
          { jour: "2026-12-01", objectif: "Rendez-vous", conversions: 3 },
          { jour: "2026-12-02", objectif: "Rendez-vous", conversions: 3 },
          { jour: "2026-12-01", objectif: "Choix appel", conversions: 7 },
        ],
        tronque: false,
      }),
      MAINTENANT,
    );
    expect(r.etat).toBe("ok");
    if (r.etat !== "ok") return;
    expect(r.perime).toBe(false);
    expect(r.objectifs[0]).toMatchObject({
      objectif: "Rendez-vous",
      total: 6,
      google: 4,
      bing: 2,
      parJour: [3, 3],
    });
    expect(r.objectifs[1]).toMatchObject({ objectif: "Choix appel", total: 7, parJour: [7] });
  });
  it("un objectif sans ligne vaut un vrai 0 (la requête a répondu) ; jours absents → null, pas 0", () => {
    const r = construireProspectsObjectifs(
      instantane("2026-12-08T04:00:00.000Z", {
        statut: "ok",
        objectifs: ["Rendez-vous"],
        lignes: [],
        jours: null,
        tronque: false,
      }),
      MAINTENANT,
    );
    expect(r.etat === "ok" && r.objectifs[0]).toMatchObject({ total: 0, parJour: null });
  });
  it("relevé de plus de 2 jours → périmé ; date illisible → périmé", () => {
    const ok = { statut: "ok", objectifs: ["x"], lignes: [], jours: [], tronque: false };
    expect(
      construireProspectsObjectifs(instantane("2026-12-05T04:00:00.000Z", ok), MAINTENANT),
    ).toMatchObject({ perime: true });
    expect(
      construireProspectsObjectifs(instantane("n'importe quoi", ok), MAINTENANT),
    ).toMatchObject({ perime: true });
  });
  it("jamais plus de PAGES_PAR_OBJECTIF pages montrées", () => {
    const lignes = Array.from({ length: 20 }, (_, i) => ligne(`/fr/p${i}`, "x", 20 - i));
    const r = construireProspectsObjectifs(
      instantane("2026-12-08T04:00:00.000Z", {
        statut: "ok",
        objectifs: ["x"],
        lignes,
        jours: [],
        tronque: false,
      }),
      MAINTENANT,
    );
    expect(r.etat === "ok" && r.objectifs[0]!.pages).toHaveLength(PAGES_PAR_OBJECTIF);
    expect(r.etat === "ok" && r.objectifs[0]!.total).toBe(210);
  });
  it("relevé éteint ou absent → indisponible avec son motif", () => {
    expect(construireProspectsObjectifs({ calculeLe: "x" }, MAINTENANT)).toEqual({
      etat: "indisponible",
      raison: "objectifs_non_releves",
    });
  });
});

describe("lireProspectsObjectifs", () => {
  it("échec de lecture : la raison exacte est rendue, jamais le texte brut", async () => {
    const releve = {
      contentGenConfig: {
        findUnique: async () => ({
          value: {
            objectifs28j: {
              statut: "indisponible",
              raison: "plausible_injoignable",
              detail: "http_401",
            },
          },
        }),
      },
    };
    expect(await lireProspectsObjectifs(releve as never, MAINTENANT)).toMatchObject({
      detail: "La clé de lecture est refusée (401).",
    });
  });

  it("base illisible → indisponible avec sa cause ; pas de ligne → indisponible", async () => {
    const ko = {
      contentGenConfig: {
        findUnique: async () => {
          throw new Error("x");
        },
      },
    };
    expect(await lireProspectsObjectifs(ko as never, MAINTENANT)).toMatchObject({
      etat: "indisponible",
      raison: "lecture_base",
      detail: expect.stringContaining("cause non reconnue"),
    });
    const vide = { contentGenConfig: { findUnique: async () => null } };
    expect(await lireProspectsObjectifs(vide as never, MAINTENANT)).toEqual({
      etat: "indisponible",
      raison: "instantane_absent",
    });
  });
});
