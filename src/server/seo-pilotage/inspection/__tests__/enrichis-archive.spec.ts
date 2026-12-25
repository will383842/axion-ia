/**
 * P-mesure-3 : résultats enrichis de l'inspection gardés en base, chemin × jour × type.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

import { detaillerEnrichis, TYPE_AUCUN } from "../enrichis";
import { archiveEnrichisActive, archiverEnrichis, depArchiveEnrichis } from "../enrichis-archive";
import { inspecterAvecEtat } from "../tache";
import { executerRotation, type DepsRotation, type ResultatInspection } from "../rotation";
import { tacheInspectionHorsListe, type DepsHorsListe } from "../hors-liste";
import {
  cumulerDeltas,
  serieEnrichisParType,
  type DeltaEnrichi,
} from "../../lecture-unique/enrichis";
import type { MagasinQuota } from "../quota";

vi.mock("@/server/content-gen/seo/gsc-client", () => ({
  // Page sans résultat enrichi : Google n'envoie PAS `richResultsResult`.
  gscInspecterUrlDetaille: vi.fn(async () => ({
    etat: "ok",
    resultat: { indexStatusResult: { verdict: "PASS" } },
  })),
}));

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
    updateMany: vi.fn(
      async (a: {
        where: { chemin: string; jour: Date; type: { notIn: string[] } };
        data: object;
      }) => {
        for (const [k, l] of lignes) {
          if (
            l.chemin === a.where.chemin &&
            l.jour.getTime() === a.where.jour.getTime() &&
            !a.where.type.notIn.includes(l.type)
          )
            lignes.set(k, { ...l, ...a.data } as Ligne);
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
const prismaDe = (t: ReturnType<typeof table>) => {
  const $transaction = vi.fn(async (ops: Promise<unknown>[]) => Promise.all(ops));
  return { gscInspectionEnrichi: t, $transaction } as never;
};

describe("détail des résultats enrichis (pur)", () => {
  it("compte éléments, valides (sans ERROR), erreurs, avertissements", () => {
    expect(detaillerEnrichis(brut)).toMatchObject({
      verdict: "PASS",
      lignes: [{ type: "FAQ", elements: 3, valides: 2, erreurs: 2, avertissements: 1 }],
    });
  });
  it("pur : rien reçu = null ; liste vide = ligne témoin", () => {
    expect(detaillerEnrichis(undefined)).toBeNull();
    expect(detaillerEnrichis({ detectedItems: [] })?.lignes).toEqual([
      { type: TYPE_AUCUN, elements: 0, valides: 0, erreurs: 0, avertissements: 0, problemes: [] },
    ]);
  });
  it("champ absent d'une réponse réussie = aucun résultat enrichi (ligne `_aucun`)", async () => {
    const r = await inspecterAvecEtat("https://axion-ia.com/fr/a");
    if (r.etat !== "ok") throw new Error("attendu ok");
    expect(r.detailEnrichis?.lignes.map((l) => l.type)).toEqual([TYPE_AUCUN]);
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
  it("2e passage du jour sans le type : sa ligne est gardée, remise à 0", async () => {
    const t = table();
    await archiverEnrichis(prismaDe(t), "/fr/a", J1, detail, null);
    await archiverEnrichis(prismaDe(t), "/fr/a", J1, detaillerEnrichis({})!, null);
    expect([...t.lignes.values()].map((l) => [l.type, l["elements"], l["erreurs"]])).toEqual([
      ["FAQ", 0, 0],
      [TYPE_AUCUN, 0, 0],
    ]);
  });
  it("les écritures d'une page passent par une seule transaction", async () => {
    const t = table();
    const prisma = prismaDe(t) as unknown as { $transaction: ReturnType<typeof vi.fn> };
    await archiverEnrichis(prisma as never, "/fr/a", J1, detail, null);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.$transaction.mock.calls[0]?.[0]).toHaveLength(2);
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
  const depsRotation = (archiver: NonNullable<DepsRotation["archiverEnrichis"]>): DepsRotation => ({
    magasinQuota: quota(),
    maintenant: () => J1,
    attendre: async () => {},
    chargerCandidats: async () =>
      ["/fr/a", "/fr/b"].map(
        (chemin) =>
          ({ chemin, typePage: "article", impressions28j: 1, inspecteeLe: null }) as never,
      ),
    derniereLigne: async () => ({
      verdict: "PASS",
      couverture: null,
      canoniqueGoogle: null,
      canoniqueDeclaree: null,
      dernierPassageRobot: null,
    }),
    ecrireLigne: vi.fn(),
    marquerVue: async () => {},
    inspecter: async () => reponse,
    archiverEnrichis: archiver,
  });

  it("rotation : archive même quand la ligne n'a pas changé", async () => {
    const archiver = vi.fn().mockResolvedValue(1);
    const bilan = await executerRotation(depsRotation(archiver));
    expect(bilan).toMatchObject({ inchangees: 2, inspectees: 2, enrichisEchecs: 0 });
    expect(archiver).toHaveBeenCalledWith("/fr/a", reponse.detailEnrichis, null);
  });

  it("rotation : les échecs d'archive sont comptés, un seul avertissement", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const bilan = await executerRotation(
      depsRotation(vi.fn().mockRejectedValue(Object.assign(new Error("x"), { code: "P2021" }))),
    );
    expect(bilan).toMatchObject({ inspectees: 2, enrichisEchecs: 2, arret: "fini" });
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("hors liste : archive avec l'interrupteur, rien sans", async () => {
    for (const [env, n] of [
      [ALLUMEE, 1],
      [{}, 0],
    ] as const) {
      const t = table();
      const prisma = {
        gscInspectionEnrichi: t,
        $transaction: vi.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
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

  it("hors liste : les échecs d'archive sont comptés, un seul avertissement", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const url = (chemin: string) => ({
      adresse: `https://axion-ia.com${chemin}`,
      chemin,
      famille: "autre",
      etatAttendu: "a_classer",
      vuGscPerfLe: null,
      inspecteLe: null,
      dernierCode: null,
    });
    const prisma = {
      gscInspectionEnrichi: table(),
      $transaction: vi.fn().mockRejectedValue(new Error("base")),
      seoUrlConnue: {
        findMany: vi.fn(async (a: { where: { siteRouteId: unknown } }) =>
          a.where.siteRouteId === null ? [url("/x"), url("/y")] : [],
        ),
        updateMany: vi.fn(async () => ({ count: 1 })),
        update: vi.fn(),
      },
      gscInspection: { findFirst: vi.fn(async () => null), create: vi.fn() },
    };
    const issue = await tacheInspectionHorsListe({
      prisma: prisma as unknown as DepsHorsListe["prisma"],
      magasinQuota: quota(),
      inspecter: async () => reponse,
      attendre: async () => {},
      maintenant: () => J1,
      env: {
        CONTENT_PILOTAGE_SEO: "true",
        SEO_INSPECTION_HORS_LISTE_ENABLED: "true",
        ...ALLUMEE,
      },
    });
    expect(issue).toMatchObject({ issue: "fait", inspectees: 2, enrichisEchecs: 2 });
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});

describe("série par type : dernier état connu de chaque chemin", () => {
  const delta = (jour: string, type: string, pages: number, valides = 0): DeltaEnrichi => ({
    jour,
    type,
    pages,
    elements: valides,
    valides,
    erreurs: 0,
    avertissements: 0,
  });
  // Deltas tels que la requête SQL les rend ; `_aucun` porte le nombre de chemins nouveaux.
  const deltas = [
    delta("2026-10-01", TYPE_AUCUN, 2),
    delta("2026-10-01", "FAQ", 2, 4),
    delta("2026-10-02", TYPE_AUCUN, 0),
    delta("2026-12-01", TYPE_AUCUN, 1),
    delta("2026-12-02", TYPE_AUCUN, 0),
    delta("2026-12-02", "FAQ", -2, -4),
  ];
  it("cumule depuis l'amorce et ne rend qu'à partir du premier jour affiché", () => {
    const s = cumulerDeltas(deltas, "2026-10-03");
    expect(s.map((j) => [j.jour, j.chemins])).toEqual([
      ["2026-12-01", 3],
      ["2026-12-02", 3],
    ]);
    // Dès le premier jour affiché, les pages vues pendant l'amorce comptent : pas de fausse hausse.
    expect(s[0]!.types["FAQ"]).toMatchObject({ pages: 2, valides: 4 });
    expect(s[1]!.types).toEqual({});
  });
  it("libellés avec entités : décodés, regroupés avec la forme lisible, sans doublon", () => {
    const [jour] = cumulerDeltas(
      [
        delta("2026-12-01", TYPE_AUCUN, 3),
        delta("2026-12-01", "Fils d&#39;Ariane", 2),
        delta("2026-12-01", "Fils d'Ariane", 1),
        delta("2026-12-01", "Métadonnées d&#x27;image", 1),
      ],
      "2026-12-01",
    );
    expect(Object.keys(jour!.types).sort()).toEqual(["Fils d'Ariane", "Métadonnées d'image"]);
    expect(jour!.types["Fils d'Ariane"]).toMatchObject({ pages: 3 });
  });
  it("une page passée de la clé encodée à la clé lisible n'est comptée qu'une fois", () => {
    const s = cumulerDeltas(
      [
        delta("2026-12-01", "Fils d&#39;Ariane", 1),
        delta("2026-12-02", "Fils d&#39;Ariane", -1),
        delta("2026-12-02", "Fils d'Ariane", 1),
      ],
      "2026-12-01",
    );
    expect(s[1]!.types).toEqual({ "Fils d'Ariane": expect.objectContaining({ pages: 1 }) });
  });
  it("lit environ 31 jours d'amorce avant J-60 et agrège en base", async () => {
    const $queryRaw = vi.fn().mockResolvedValue(deltas);
    const serie = await serieEnrichisParType({ $queryRaw } as never, J2);
    expect($queryRaw.mock.calls[0]).toContain("2026-09-02"); // J-91
    expect(serie?.jours.map((j) => j.jour)).toEqual(
      ["2026-10-01", "2026-10-02", "2026-12-01", "2026-12-02"].filter((j) => j >= "2026-10-03"),
    );
  });
  it("table absente = série vide ; autre panne = null", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const avec = (err: unknown) =>
      serieEnrichisParType({ $queryRaw: vi.fn().mockRejectedValue(err) } as never, J2);
    expect(await avec({ code: "P2010", meta: { code: "42P01" } })).toEqual({ jours: [] });
    expect(await avec(new Error("x"))).toBeNull();
  });
});

describe("migration de l'archive", () => {
  it("est rejouable : chaque création accepte un objet déjà présent", () => {
    const sql = readFileSync(
      "prisma/migrations/20261223140000_gsc_inspection_enrichi/migration.sql",
      "utf8",
    );
    const creations = sql.match(/^CREATE .*$/gm) ?? [];
    expect(creations.length).toBe(4);
    for (const c of creations) expect(c).toContain(" IF NOT EXISTS ");
  });
});
