import { describe, expect, it } from "vitest";

import {
  construireReponseGardee,
  lireConfigConcurrents,
} from "@/server/content-gen/seo/panel-geo/concurrents";
import { cleMois } from "@/server/content-gen/seo/panel-geo/stockage-concurrents";
import {
  construireGeoConcurrents,
  DERNIERES_REPONSES,
  lireGeoConcurrents,
  lireSaisieConcurrents,
} from "../geo-concurrents";

const MAINTENANT = new Date("2026-12-08T10:00:00.000Z");
const CONFIG = lireConfigConcurrents({
  actif: true,
  concurrents: [{ id: "alpha", nom: "Alpha Exemple", domaines: ["alpha.test"], alias: [] }],
});
const rep = (date: string, texte: string, urls: string[] = [], q = "Q1", moteur = "openai") =>
  construireReponseGardee({
    date,
    questionId: q,
    moteur,
    question: "Question ?",
    texte,
    urls,
    config: CONFIG,
  });
const NOMS = [{ id: "alpha", nom: "Alpha Exemple" }];

describe("construireGeoConcurrents : présence, avec/sans lien, part de voix", () => {
  const reponses = [
    rep("2026-12-05", "Axion-IA et Alpha Exemple.", [
      "https://axion-ia.com/fr",
      "https://alpha.test/x",
    ]),
    rep("2026-12-05", "Alpha Exemple seul.", [], "Q2"),
    rep("2026-12-04", "Rien de suivi ici.", [], "Q3"),
    rep("2026-12-04", "Axion IA est cité.", [], "Q4"),
  ];
  it("compte par marque sur la fenêtre", () => {
    const r = construireGeoConcurrents(NOMS, reponses, MAINTENANT);
    expect(r.etat).toBe("ok");
    if (r.etat !== "ok") return;
    expect(r.total).toBe(4);
    const axion = r.entites.find((e) => e.estAxion)!;
    const alpha = r.entites.find((e) => e.id === "alpha")!;
    expect(axion).toMatchObject({ presences: 2, avecLien: 1, sansLien: 1, presence: 0.5 });
    expect(alpha).toMatchObject({ presences: 2, avecLien: 1, sansLien: 1 });
    expect(axion.partDeVoix).toBeCloseTo(0.5);
    expect(alpha.partDeVoix).toBeCloseTo(0.5);
    expect(r.perime).toBe(false);
    expect(r.derniereReponse).toBe("2026-12-05");
  });
  it("marque ajoutée après coup : jugée sur les seules réponses où elle a été cherchée", () => {
    const noms = [...NOMS, { id: "beta", nom: "Beta Exemple" }];
    const apres = construireReponseGardee({
      date: "2026-12-06",
      questionId: "Q5",
      moteur: "openai",
      question: "Question ?",
      texte: "Beta Exemple et Alpha Exemple.",
      urls: [],
      config: lireConfigConcurrents({
        actif: true,
        concurrents: [
          { id: "alpha", nom: "Alpha Exemple", domaines: [], alias: [] },
          { id: "beta", nom: "Beta Exemple", domaines: [], alias: [] },
        ],
      }),
    });
    const r = construireGeoConcurrents(noms, [...reponses, apres], MAINTENANT);
    if (r.etat !== "ok") throw new Error("attendu ok");
    const par = (id: string) => r.entites.find((e) => e.id === id)!;
    expect(par("beta")).toMatchObject({ presences: 1, presence: 1 });
    expect(par("alpha").presence).toBeCloseTo(3 / 5);
    // Part de voix sur des taux comparables : 1 / (0,4 axion + 0,6 alpha + 1 beta).
    expect(par("beta").partDeVoix).toBeCloseTo(1 / (2 / 5 + 3 / 5 + 1));
    const jamais = construireGeoConcurrents(noms, reponses, MAINTENANT);
    expect(jamais.etat === "ok" && jamais.entites.find((e) => e.id === "beta")).toMatchObject({
      presence: null,
      partDeVoix: null,
    });
  });
  it("personne présent : part de voix null (jamais 0 ni NaN) ; aucune réponse : présence null", () => {
    const r = construireGeoConcurrents(NOMS, [rep("2026-12-05", "Rien.")], MAINTENANT);
    expect(
      r.etat === "ok" && r.entites.every((e) => e.partDeVoix === null && e.presences === 0),
    ).toBe(true);
    const v = construireGeoConcurrents(NOMS, [], MAINTENANT);
    expect(v.etat === "ok" && v.entites.every((e) => e.presence === null)).toBe(true);
    expect(v.etat === "ok" && v.perime).toBe(true);
  });
  it("ignore ce qui est hors des 28 jours ; périmé après 5 jours ; dernières bornées et triées", () => {
    const vieille = rep("2026-10-01", "Axion-IA.");
    const r = construireGeoConcurrents(NOMS, [vieille, rep("2026-12-01", "Axion-IA.")], MAINTENANT);
    expect(r.etat === "ok" && r.total).toBe(1);
    expect(r.etat === "ok" && r.perime).toBe(true);
    const beaucoup = Array.from({ length: 12 }, (_, i) =>
      rep(`2026-12-0${(i % 7) + 1}`, "Axion-IA.", [], `Q${i}`),
    );
    const b = construireGeoConcurrents(NOMS, beaucoup, MAINTENANT);
    expect(b.etat === "ok" && b.dernieres).toHaveLength(DERNIERES_REPONSES);
    expect(b.etat === "ok" && b.dernieres[0]!.date >= b.dernieres[1]!.date).toBe(true);
  });
  it("un concurrent retiré de la liste disparaît (ses anciennes mentions sont ignorées)", () => {
    const r = construireGeoConcurrents([], reponses, MAINTENANT);
    expect(r.etat === "ok" && r.entites).toHaveLength(1);
  });
});

describe("lireGeoConcurrents", () => {
  const baseOu = (config: unknown, mois: Record<string, unknown> = {}) =>
    ({
      contentGenConfig: {
        findUnique: async (a: { where: { key: string } }) => {
          if (a.where.key === "geo_panel_concurrents")
            return config === undefined ? null : { value: config };
          return a.where.key in mois ? { value: mois[a.where.key] } : null;
        },
      },
    }) as never;
  it("sans liste validée → non_configure ; base illisible → null", async () => {
    expect(await lireGeoConcurrents(baseOu(undefined), MAINTENANT)).toEqual({
      etat: "non_configure",
    });
    expect(await lireGeoConcurrents(baseOu({ actif: false, concurrents: [] }), MAINTENANT)).toEqual(
      { etat: "non_configure" },
    );
    const ko = {
      contentGenConfig: {
        findUnique: async () => {
          throw new Error("x");
        },
      },
    } as never;
    expect(await lireGeoConcurrents(ko, MAINTENANT)).toBeNull();
    expect(await lireSaisieConcurrents(ko)).toBeNull();
  });
  it("lit le mois courant ET le précédent (fenêtre à cheval)", async () => {
    const cfg = {
      actif: true,
      concurrents: [{ id: "alpha", nom: "Alpha Exemple", domaines: [], alias: [] }],
    };
    const r = await lireGeoConcurrents(
      baseOu(cfg, {
        [cleMois("2026-12-01")]: { reponses: [rep("2026-12-02", "Axion-IA.")] },
        [cleMois("2026-11-01")]: { reponses: [rep("2026-11-20", "Alpha Exemple.")] },
      }),
      MAINTENANT,
    );
    expect(r).toMatchObject({ etat: "ok", total: 2 });
  });
});
