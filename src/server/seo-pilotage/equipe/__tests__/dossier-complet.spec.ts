import { describe, expect, it, vi } from "vitest";

import { existsSync, readFileSync } from "node:fs";

import {
  CLES_LIGNES,
  CLE_FICHE_MENSUELLE,
  QUESTIONS_COPILOT,
  validerDepotFiche,
} from "../../ecran/lecture-manuelle";
import { construireDossier, TAILLE_MAX_DOSSIER } from "../dossier";

const SECTIONS = [
  "sitemaps",
  "ameliorations",
  "sondes",
  "exploration",
  "hote",
  "liens",
  "geo",
  "lectureManuelle",
] as const;

function prismaVide(surcharges: Record<string, unknown> = {}) {
  const vide = {
    findMany: vi.fn().mockResolvedValue([]),
    findUnique: vi.fn().mockResolvedValue(null),
    groupBy: vi.fn().mockResolvedValue([]),
    count: vi.fn().mockResolvedValue(0),
  };
  return {
    gscImportRun: vide,
    gscPageJour: vide,
    gscRequete: vide,
    gscPageRequeteJour: vide,
    gscInspection: vide,
    seoOpportunite: vide,
    seoModification: vide,
    contentGenConfig: vide,
    geoPanelReponse: vide,
    robotIaJour: vide,
    bingPageSemaine: vide,
    rendezVousArrivee: vide,
    ...surcharges,
  };
}
const NOW = new Date("2026-12-07T10:00:00Z");
const panne = {
  findMany: vi.fn().mockRejectedValue(new Error("x")),
  findUnique: vi.fn().mockRejectedValue(new Error("x")),
  groupBy: vi.fn().mockRejectedValue(new Error("x")),
  count: vi.fn().mockRejectedValue(new Error("x")),
};

describe("dossier : suivi des corrections (V4-2)", () => {
  it("section déclarée dans `sources`, « indisponible » si la lecture échoue (jamais zéro)", async () => {
    const d = (await construireDossier(
      prismaVide({ seoOpportunite: panne }) as never,
      "2026-S50",
      NOW,
    )) as unknown as Record<string, unknown> & { sources: Record<string, string> };
    expect(d.suiviCorrections).toBe("indisponible");
    expect(d.sources["suiviCorrections"]).toBe("indisponible");
  });
  it("aucune correction suivie : section lisible, compteurs à 0 réels, aucune requête de recherche", async () => {
    const d = (await construireDossier(prismaVide() as never, "2026-S50", NOW)) as unknown as {
      suiviCorrections: { compteurs: { suivies: number }; aValider: unknown[] };
      sources: Record<string, string>;
    };
    expect(d.sources["suiviCorrections"]).toBe("ok");
    expect(d.suiviCorrections.compteurs.suivies).toBe(0);
    expect(JSON.stringify(d.suiviCorrections)).not.toMatch(/requete/i);
  });
});

describe("dossier complet (lot 29)", () => {
  it("porte les nouvelles sections et les déclare dans `sources`", async () => {
    const d = (await construireDossier(
      prismaVide() as never,
      "2026-S50",
      NOW,
    )) as unknown as Record<string, unknown> & { sources: Record<string, string> };
    for (const s of SECTIONS) expect(d).toHaveProperty(s);
    for (const s of [...SECTIONS]) expect(d.sources).toHaveProperty(s);
  });

  it("une source absente rend « indisponible », jamais zéro", async () => {
    const d = (await construireDossier(
      prismaVide() as never,
      "2026-S50",
      NOW,
    )) as unknown as Record<string, unknown>;
    for (const s of ["sitemaps", "sondes", "exploration", "hote", "liens"])
      expect(d[s]).toBe("indisponible");
    const geo = d["geo"] as Record<string, unknown>;
    for (const s of ["panel", "robotsIa", "citabilite", "bing"])
      expect(geo[s]).toBe("indisponible");
  });

  it("une panne de base rend « indisponible » pour chaque section", async () => {
    const d = (await construireDossier(
      prismaVide({
        contentGenConfig: panne,
        geoPanelReponse: panne,
        robotIaJour: panne,
        bingPageSemaine: panne,
      }) as never,
      "2026-S50",
      NOW,
    )) as unknown as Record<string, unknown>;
    expect(d["hote"]).toBe("indisponible");
    expect((d["geo"] as Record<string, unknown>)["panel"]).toBe("indisponible");
    expect((d["geo"] as Record<string, unknown>)["bing"]).toBe("indisponible");
  });

  it("geo : URL citées par type de page, robots d'IA et Bing agrégés", async () => {
    const p = prismaVide({
      geoPanelReponse: {
        findMany: vi.fn().mockResolvedValue([
          {
            moteur: "claude",
            presente: true,
            rang: 2,
            urlsCitees: ["https://axion-ia.com/fr/tarifs", "https://x.com/a"],
            domainesCites: [],
          },
          {
            moteur: "claude",
            presente: false,
            rang: null,
            urlsCitees: ["https://axion-ia.com/fr/tarifs"],
            domainesCites: [],
          },
        ]),
      },
      robotIaJour: {
        groupBy: vi
          .fn()
          .mockResolvedValue([{ robot: "GPTBot", famille: "ia", _sum: { nombre: 12 } }]),
      },
      bingPageSemaine: {
        groupBy: vi
          .fn()
          .mockResolvedValue([
            { page: "/fr/tarifs", _sum: { clics: 3, impressions: 40, positionSum: 80 } },
          ]),
      },
    });
    const d = (await construireDossier(p as never, "2026-S50", NOW)) as unknown as {
      geo: {
        panel: { parMoteur: object[]; urlsParType: unknown[] };
        robotsIa: object[];
        bing: { principales: object[] };
      };
    };
    expect(d.geo.panel.parMoteur[0]).toMatchObject({ moteur: "claude", reponses: 2, presentes: 1 });
    expect(d.geo.panel.urlsParType.length).toBeGreaterThan(0);
    expect(d.geo.robotsIa[0]).toMatchObject({ robot: "GPTBot", passages: 12 });
    expect(d.geo.bing.principales[0]).toMatchObject({
      page: "/fr/tarifs",
      clics: 3,
      impressions: 40,
    });
  });

  it("lecture manuelle : sans fiche, toutes les lignes (dont Bing AI) sont « non lues »", async () => {
    const d = (await construireDossier(prismaVide() as never, "2026-S50", NOW)) as unknown as {
      lectureManuelle: { global: string; lignes: { cle: string; etat: string }[] };
    };
    expect(d.lectureManuelle.global).toBe("non_lu");
    const cles = d.lectureManuelle.lignes.map((l) => l.cle);
    for (const c of ["bing_ai_performance", "associations", "emails_google"])
      expect(cles).toContain(c);
    expect(d.lectureManuelle.lignes.every((l) => l.etat === "non_lu")).toBe(true);
  });

  it("lecture manuelle : une fiche déposée sous la clé de l'écrivain est lue (écrivain ↔ lecteur)", async () => {
    const lignes: Record<string, unknown> = {};
    for (const c of CLES_LIGNES) lignes[c] = { statut: "rien_a_signaler" };
    const r = validerDepotFiche({
      lueLe: "2026-12-03",
      lignes,
      copilot: QUESTIONS_COPILOT.map((question) => ({ question, reponse: "ok" })),
    });
    if (!r.ok) throw new Error(r.erreurs.join(";"));
    const magasin = new Map<string, string>([[CLE_FICHE_MENSUELLE, JSON.stringify(r.fiche)]]);
    const redis = { get: async (k: string) => magasin.get(k) ?? null };
    const d = (await construireDossier(
      prismaVide() as never,
      "2026-S50",
      NOW,
      redis,
    )) as unknown as {
      lectureManuelle: { lignes: { etat: string }[] };
    };
    expect(d.lectureManuelle.lignes.every((l) => l.etat === "rien_a_signaler")).toBe(true);
  });

  it("lecture manuelle : une fiche stockée à 10 lignes (avant K3) ne rend pas le dossier « indisponible »", async () => {
    const lignes: Record<string, unknown> = {};
    for (const c of CLES_LIGNES) lignes[c] = { statut: "rien_a_signaler" };
    for (const c of ["pages_motifs", "signaux_web", "https", "ameliorations"]) delete lignes[c];
    const magasin = new Map<string, string>([
      [
        CLE_FICHE_MENSUELLE,
        JSON.stringify({
          lueLe: "2026-12-03",
          lignes,
          copilot: QUESTIONS_COPILOT.map((question) => ({ question, reponse: "ok" })),
        }),
      ],
    ]);
    const redis = { get: async (k: string) => magasin.get(k) ?? null };
    const d = (await construireDossier(
      prismaVide() as never,
      "2026-S50",
      NOW,
      redis,
    )) as unknown as {
      lectureManuelle: { global: string; lignes: { cle: string; etat: string }[] };
    };
    expect(d.lectureManuelle).not.toBeNull();
    expect(d.lectureManuelle.lignes.filter((l) => l.etat === "non_lu").map((l) => l.cle)).toEqual([
      "pages_motifs",
      "signaux_web",
      "https",
      "ameliorations",
    ]);
  });

  it("lecture manuelle : une note citant un e-mail ou un téléphone ne sort pas dans le dossier", async () => {
    const lignes: Record<string, unknown> = {};
    for (const c of CLES_LIGNES) lignes[c] = { statut: "rien_a_signaler" };
    lignes["utilisateurs"] = { statut: "a_signaler", note: "x@y.fr 06 12 34 56 78" };
    const r = validerDepotFiche({
      lueLe: "2026-12-03",
      lignes,
      copilot: QUESTIONS_COPILOT.map((question) => ({ question, reponse: "ok" })),
    });
    if (!r.ok) throw new Error(r.erreurs.join(";"));
    const magasin = new Map<string, string>([[CLE_FICHE_MENSUELLE, JSON.stringify(r.fiche)]]);
    const redis = { get: async (k: string) => magasin.get(k) ?? null };
    const d = await construireDossier(prismaVide() as never, "2026-S50", NOW, redis);
    const json = JSON.stringify(d);
    expect(json).not.toContain("@");
    expect(json).not.toContain("06 12 34 56 78");
    expect(json).toContain("[retiré]");
  });

  it("la clé de la fiche est celle du formulaire de dépôt, déclarée une seule fois", () => {
    expect(CLE_FICHE_MENSUELLE).toBe("seo:lecture-mensuelle:fiche");
    const stockage = "src/server/seo-pilotage/ecran/lecture-manuelle-stockage.ts";
    if (!existsSync(stockage)) return; // le formulaire (#2955) n'est pas encore dans cette branche
    const src = readFileSync(stockage, "utf8");
    expect(src).not.toMatch(/const CLE_FICHE_MENSUELLE\s*=/); // importée, jamais redéclarée
    expect(src).toContain("CLE_FICHE_MENSUELLE");
  });

  it("reste sous 1,5 Mo, sans adresse e-mail ni téléphone", async () => {
    const urls = Array.from(
      { length: 3000 },
      (_, i) => `https://axion-ia.com/fr/blog/jean.dupont@x.fr-${i}`,
    );
    const p = prismaVide({
      geoPanelReponse: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            { moteur: "claude", presente: true, rang: 1, urlsCitees: urls, domainesCites: [] },
          ]),
      },
      bingPageSemaine: {
        groupBy: vi.fn().mockResolvedValue(
          Array.from({ length: 5000 }, (_, i) => ({
            page: `/fr/p${i}/06 12 34 56 78`,
            _sum: { clics: 1, impressions: 2, positionSum: 3 },
          })),
        ),
      },
    });
    const d = await construireDossier(p as never, "2026-S50", NOW);
    const json = JSON.stringify(d);
    expect(Buffer.byteLength(json)).toBeLessThanOrEqual(TAILLE_MAX_DOSSIER);
    expect(json).not.toMatch(/@/);
    expect(json).not.toMatch(/06 12 34 56 78/);
  });
});

describe("dossier : section objectifs (G14)", () => {
  it("sans source lisible : « indisponible », jamais six lignes à zéro", async () => {
    const d = (await construireDossier(prismaVide() as never, "2026-S50", NOW)) as unknown as {
      objectifs: unknown;
      sources: Record<string, string>;
    };
    expect(d.objectifs).toBe("indisponible");
    expect(d.sources["objectifs"]).toBe("indisponible");
  });

  it("avec des clics : valeurs, feux et tendance par objectif", async () => {
    const p = prismaVide({
      gscPageJour: {
        findMany: vi.fn().mockResolvedValue([]),
        groupBy: vi.fn().mockResolvedValue([]),
        aggregate: vi
          .fn()
          .mockResolvedValue({ _sum: { clics: 100, impressions: 2000, positionSum: 20000 } }),
      },
    });
    const d = (await construireDossier(p as never, "2026-S50", NOW)) as unknown as {
      objectifs: { objectifs: Array<{ cle: string; actuelle: number | null; feu: string }> };
      sources: Record<string, string>;
    };
    expect(d.sources["objectifs"]).toBe("ok");
    const clics = d.objectifs.objectifs.find((o) => o.cle === "clics");
    expect(clics?.actuelle).toBe(100);
    expect(d.objectifs.objectifs).toHaveLength(6);
    expect(d.objectifs.objectifs.find((o) => o.cle === "prospects")?.actuelle).toBeNull();
  });
});
