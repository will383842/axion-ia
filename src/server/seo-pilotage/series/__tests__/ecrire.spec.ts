// P-mesure-7 : un instantané réécrit devient aussi une ligne datée, sans chemin de page.
import { describe, expect, it } from "vitest";

import { enregistrerPoint, resumerCoherence, resumerImages, resumerSourcesSite } from "../ecrire";
import { fausseBase } from "./fausse-base";

const env = { SEO_SERIES_DATEES_ENABLED: "true" };

describe("séries datées (P-mesure-7)", () => {
  it("éteint : rien n'est écrit", async () => {
    const b = fausseBase();
    await enregistrerPoint(b, "hote", { etat: "ok" }, new Date(), {});
    expect(b.journal).toEqual([]);
  });

  it("2 passages à 2 jours = 2 lignes ; le même jour = 1 ligne", async () => {
    const b = fausseBase();
    for (const d of ["2026-12-23T06:00:00Z", "2026-12-24T06:00:00Z", "2026-12-24T18:00:00Z"]) {
      await enregistrerPoint(b, "hote", { etat: d }, new Date(d), env);
    }
    expect(b.seoSerieJour.lignes.map((l) => l.valeur)).toEqual([
      { etat: "2026-12-23T06:00:00Z" },
      { etat: "2026-12-24T18:00:00Z" },
    ]);
  });

  it("table absente ou base en panne : la tâche n'échoue pas", async () => {
    await expect(enregistrerPoint({}, "hote", {}, new Date(), env)).resolves.toBeUndefined();
  });

  it("les résumés ne gardent aucun chemin de page", () => {
    const sources = resumerSourcesSite({
      calculeLe: "x",
      plausible: {
        statut: "ok",
        pages: [
          { page: "/fr/a", google: 2, bing: 1, ia: 3, parIA: { chatgpt: 3 }, conversions: null },
        ],
      },
      pagesArrivee28j: { statut: "indisponible", raison: "r" },
      sentry: {
        statut: "ok",
        pages: [{ chemin: "/fr/b", serveur: 1, client: 2 }],
        alertes: ["/fr/b"],
      },
    });
    expect(sources).toMatchObject({
      plausible: { google: 2, bing: 1, ia: 3, parIA: { chatgpt: 3 } },
      pagesArrivee28j: "indisponible",
      sentry: { serveur: 1, client: 2, alertes: 1 },
    });
    const images = resumerImages({
      totalPages: 1,
      agregat: { parType: [], parDefaut: {}, typesEnAlerte: [], piresPages: [{ chemin: "/fr/c" }] },
    } as never);
    expect(JSON.stringify([sources, images])).not.toContain("/fr/");
  });

  it("une donnée absente reste absente : jamais un 0 (relecture 457)", () => {
    const page = { page: "/fr/a", google: 2, bing: 0, ia: 0, direct: 1, autres: 0, total: 3 };
    const resumer = (versAppel: number | null, tronque?: boolean) =>
      resumerSourcesSite({
        calculeLe: "x",
        plausible: { statut: "indisponible", raison: "r" },
        pagesArrivee28j: {
          statut: "ok",
          pages: [{ ...page, versAppel }],
          ...(tronque === undefined ? {} : { tronque }),
        },
        sentry: { statut: "indisponible", raison: "r" },
      }).pagesArrivee28j;
    expect(resumer(null)).toMatchObject({ total: 3, versAppel: null, tronque: null });
    expect(resumer(0, true)).toMatchObject({ versAppel: 0, tronque: true });
    const coherence = { termine: false, total: 1, ok: 0, parMotif: {}, parSousPlan: {} };
    expect(resumerCoherence(coherence as never).illisibles).toBeNull();
  });
});
