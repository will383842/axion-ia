/**
 * P-mesure-3 : résultats enrichis de l'inspection gardés en base, chemin × jour × type.
 */
import { describe, expect, it, vi } from "vitest";

import { detaillerEnrichis, TYPE_AUCUN } from "../enrichis";
import { archiveEnrichisActive, archiverEnrichis, depArchiveEnrichis } from "../enrichis-archive";
import { executerRotation, type DepsRotation, type ResultatInspection } from "../rotation";
import { tacheInspectionHorsListe, type DepsHorsListe } from "../hors-liste";
import {
  construireSerieEnrichis,
  serieEnrichisParType,
  type LigneEnrichieLue,
} from "../../lecture-unique/enrichis";
import type { MagasinQuota } from "../quota";

const J1 = new Date("2026-12-01T05:00:00Z");
const J2 = new Date("2026-12-02T05:00:00Z");
const ALLUMEE = { SEO_ENRICHIS_ARCHIVE_ENABLED: "true" };

const item = (...graves: string[]) => ({
  issues: graves.map((severity) => ({ severity, issueMessage: `champ ${severity}` })),
});
const brut = {
  verdict: "PASS",
  detectedItems: [
    { richResultType: "FAQ", items: [item(), item("WARNING"), item("ERROR", "ERROR")] },
  ],
};

interface Ligne extends Record<string, unknown> {
  chemin: string;
  jour: Date;
  type: string;
}
const cle = (l: { chemin: string; jour: Date; type: string }) =>
  `${l.chemin}|${l.jour.toISOString().slice(0, 10)}|${l.type}`;

function table() {
  const lignes = new Map<string, Ligne>();
  return {
    lignes,
    deleteMany: vi.fn(
      async (a: { where: { chemin: string; jour: Date; type: { notIn: string[] } } }) => {
        for (const [k, l] of lignes) {
          if (
            l.chemin === a.where.chemin &&
            l.jour.getTime() === a.where.jour.getTime() &&
            !a.where.type.notIn.includes(l.type)
          )
            lignes.delete(k);
        }
      },
    ),
    upsert: vi.fn(async (a: { create: Ligne; update: object }) => {
      const k = cle(a.create);
      const avant = lignes.get(k);
      lignes.set(k, avant ? ({ ...avant, ...a.update } as Ligne) : a.create);
    }),
  };
}
const prismaDe = (t: ReturnType<typeof table>) => ({ gscInspectionEnrichi: t }) as never;

describe("détail des résultats enrichis (pur)", () => {
  it("compte éléments, valides (sans ERROR), erreurs, avertissements", () => {
    expect(detaillerEnrichis(brut)).toMatchObject({
      verdict: "PASS",
      lignes: [{ type: "FAQ", elements: 3, valides: 2, erreurs: 2, avertissements: 1 }],
    });
  });
  it("résultat absent = inconnu ; liste vide = ligne témoin", () => {
    expect(detaillerEnrichis(undefined)).toBeNull();
    expect(detaillerEnrichis({ detectedItems: [] })?.lignes).toEqual([
      { type: TYPE_AUCUN, elements: 0, valides: 0, erreurs: 0, avertissements: 0, problemes: [] },
    ]);
  });
  it("un type répété est fusionné ; les messages sont bornés à 8 Ko", () => {
    const items = Array.from({ length: 300 }, (_, i) => ({
      issues: [{ severity: "ERROR", issueMessage: `${i} ${"é".repeat(400)}` }],
    }));
    const d = detaillerEnrichis({
      detectedItems: [
        { richResultType: "FAQ", items },
        { richResultType: "FAQ", items: [item()] },
      ],
    });
    expect(d?.lignes).toHaveLength(1);
    expect(d?.lignes[0]).toMatchObject({ elements: 301, valides: 1, erreurs: 300 });
    expect(Buffer.byteLength(JSON.stringify(d?.lignes[0]?.problemes))).toBeLessThanOrEqual(8192);
  });
});

describe("écriture en base", () => {
  const detail = detaillerEnrichis(brut)!;
  it("interrupteur : « true » exact seulement ; éteint = aucune dépendance branchée", () => {
    for (const v of [undefined, "1", "TRUE"])
      expect(archiveEnrichisActive({ SEO_ENRICHIS_ARCHIVE_ENABLED: v })).toBe(false);
    expect(depArchiveEnrichis(prismaDe(table()), () => J1, {})).toEqual({});
    expect(depArchiveEnrichis(prismaDe(table()), () => J1, ALLUMEE)).toHaveProperty(
      "archiverEnrichis",
    );
  });
  it("2 jours = 2 jeux de lignes ; 2 passages le même jour = pas de doublon", async () => {
    const t = table();
    await archiverEnrichis(prismaDe(t), "/fr/a", J1, detail, null);
    await archiverEnrichis(prismaDe(t), "/fr/a", J2, detail, null);
    await archiverEnrichis(prismaDe(t), "/fr/a", J2, detail, null);
    expect([...t.lignes.keys()].sort()).toEqual(["/fr/a|2026-12-01|FAQ", "/fr/a|2026-12-02|FAQ"]);
  });
  it("2e passage du jour sans le type : sa ligne est remplacée par la ligne témoin", async () => {
    const t = table();
    await archiverEnrichis(prismaDe(t), "/fr/a", J1, detail, null);
    await archiverEnrichis(prismaDe(t), "/fr/a", J1, detaillerEnrichis({})!, null);
    expect([...t.lignes.keys()]).toEqual([`/fr/a|2026-12-01|${TYPE_AUCUN}`]);
  });
  it("table absente (P2021) : 0 ligne, aucune erreur", async () => {
    const t = table();
    t.deleteMany.mockRejectedValue(Object.assign(new Error("absente"), { code: "P2021" }));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await archiverEnrichis(prismaDe(t), "/fr/a", J1, detail, null)).toBe(0);
  });
});

const quota = (): MagasinQuota => {
  let pris = 0;
  return { reserver: async (_c, _u, n) => (pris++ < 1800 ? n : 0) };
};
const reponse: ResultatInspection = {
  etat: "ok",
  resultat: { verdict: "PASS" },
  detailEnrichis: detaillerEnrichis(brut),
};

describe("les deux chemins d'inspection", () => {
  it("rotation : archive même quand la ligne n'a pas changé ; un échec ne casse rien", async () => {
    const archiverEnrichisDep = vi.fn().mockRejectedValue(new Error("base"));
    const deps: DepsRotation = {
      magasinQuota: quota(),
      maintenant: () => J1,
      attendre: async () => {},
      chargerCandidats: async () => [
        { chemin: "/fr/a", typePage: "article", impressions28j: 1, inspecteeLe: null } as never,
      ],
      derniereLigne: async () => ({
        chemin: "/fr/a",
        verdict: "PASS",
        couverture: null,
        canoniqueGoogle: null,
        canoniqueDeclaree: null,
        dernierPassageRobot: null,
      }),
      ecrireLigne: vi.fn(),
      marquerVue: async () => {},
      inspecter: async () => reponse,
      archiverEnrichis: archiverEnrichisDep,
    };
    const bilan = await executerRotation(deps);
    expect(bilan).toMatchObject({ inchangees: 1, inspectees: 1, arret: "fini" });
    expect(archiverEnrichisDep).toHaveBeenCalledWith("/fr/a", reponse.detailEnrichis, null);
  });

  it("hors liste : archive avec l'interrupteur, rien sans", async () => {
    for (const [env, n] of [
      [ALLUMEE, 1],
      [{}, 0],
    ] as const) {
      const t = table();
      const prisma = {
        gscInspectionEnrichi: t,
        seoUrlConnue: {
          findMany: vi.fn(async (a: { where: { siteRouteId: unknown } }) =>
            a.where.siteRouteId === null
              ? [
                  {
                    adresse: "https://axion-ia.com/x",
                    chemin: "/x",
                    famille: "autre",
                    etatAttendu: "a_classer",
                    vuGscPerfLe: null,
                    inspecteLe: null,
                    dernierCode: null,
                  },
                ]
              : [],
          ),
          updateMany: vi.fn(async () => ({ count: 1 })),
          update: vi.fn(),
        },
        gscInspection: { findFirst: vi.fn(async () => null), create: vi.fn() },
      };
      await tacheInspectionHorsListe({
        prisma: prisma as unknown as DepsHorsListe["prisma"],
        magasinQuota: quota(),
        inspecter: async () => reponse,
        attendre: async () => {},
        maintenant: () => J1,
        env: {
          CONTENT_PILOTAGE_SEO: "true",
          SEO_INSPECTION_HORS_LISTE_ENABLED: "true",
          ...env,
        },
      });
      expect(t.lignes.size).toBe(n);
    }
  });
});

describe("série par type : dernier état connu de chaque chemin", () => {
  const l = (chemin: string, jour: string, type: string, valides: number): LigneEnrichieLue => ({
    chemin,
    jour,
    type,
    elements: valides,
    valides,
    erreurs: 0,
    avertissements: 0,
  });
  const lignes = [
    l("/a", "2026-12-01", "FAQ", 2),
    l("/a", "2026-12-01", "JobPosting", 1),
    l("/b", "2026-12-01", "JobPosting", 5),
    // /a perd ses offres d'emploi ; /b n'est pas réinspectée ; /c n'a aucun résultat.
    l("/a", "2026-12-02", "FAQ", 2),
    l("/c", "2026-12-02", TYPE_AUCUN, 0),
    // /b n'a plus rien.
    l("/b", "2026-12-03", TYPE_AUCUN, 0),
  ];
  it("série exacte, avec un type qui disparaît et le nombre de chemins couverts", () => {
    const s = construireSerieEnrichis([...lignes].reverse());
    expect(s.map((j) => [j.jour, j.chemins])).toEqual([
      ["2026-12-01", 2],
      ["2026-12-02", 3],
      ["2026-12-03", 3],
    ]);
    const vu = (i: number) =>
      Object.fromEntries(Object.entries(s[i]!.types).map(([t, v]) => [t, [v.pages, v.valides]]));
    expect(vu(0)).toEqual({ FAQ: [1, 2], JobPosting: [2, 6] });
    expect(vu(1)).toEqual({ FAQ: [1, 2], JobPosting: [1, 5] });
    expect(vu(2)).toEqual({ FAQ: [1, 2] });
  });
  it("table absente = série vide ; autre panne = null", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const avec = (err: unknown) =>
      serieEnrichisParType(
        { gscInspectionEnrichi: { findMany: vi.fn().mockRejectedValue(err) } } as never,
        J2,
      );
    expect(await avec({ code: "P2021" })).toEqual({ jours: [], tronque: false });
    expect(await avec(new Error("x"))).toBeNull();
  });
});
