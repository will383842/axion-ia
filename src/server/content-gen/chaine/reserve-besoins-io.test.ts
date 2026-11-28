import { describe, expect, it, vi } from "vitest";

import {
  alimenterReserveBesoins,
  composerRequetesSearchConsole,
  enregistrerBesoins,
  lireRequetesSearchConsole,
  type DependancesAlimenterReserve,
  type PrismaReserveBesoins,
  type PrismaSearchConsole,
} from "./reserve-besoins-io";
import { ligneDepuisQuestionDirigeant } from "./reserve-besoins";
import type { AppelModele } from "./roles/commun";

const ALLUME = {
  CONTENT_CHAINE_EDITORIALE: "true",
  CONTENT_CHAINE_ROLE_CHERCHEUR: "true",
};

const ligne = (question: string) =>
  ligneDepuisQuestionDirigeant({ question, reference: null }, new Date("2026-11-28T10:00:00Z"));

function prismaFake(
  over: {
    readonly run?: { readonly jour: Date } | null;
    readonly groupes?: ReadonlyArray<unknown>;
    readonly textes?: ReadonlyArray<{ readonly id: number; readonly texte: string }>;
    readonly existantes?: ReadonlyArray<string>;
    readonly creationEchoue?: boolean;
  } = {},
) {
  const create = vi.fn(async () => {
    if (over.creationEchoue) throw new Error("écriture impossible");
    return { id: `besoin-${create.mock.calls.length}` };
  });
  const p = {
    gscImportRun: { findFirst: vi.fn().mockResolvedValue(over.run ?? null) },
    gscPageRequeteJour: { groupBy: vi.fn().mockResolvedValue(over.groupes ?? []) },
    gscRequete: { findMany: vi.fn().mockResolvedValue(over.textes ?? []) },
    contenuBesoin: {
      findMany: vi
        .fn()
        .mockResolvedValue((over.existantes ?? []).map((question) => ({ question }))),
      create,
    },
  };
  return p;
}

const typePrisma = (p: ReturnType<typeof prismaFake>) => p as unknown as PrismaSearchConsole;

const typeReserve = (p: ReturnType<typeof prismaFake>) => p as unknown as PrismaReserveBesoins;

describe("composerRequetesSearchConsole", () => {
  it("garde les requêtes sans clic ou en positions 8-30, au-dessus du plancher d'impressions", () => {
    const groupes = [
      { requeteId: 1, clics: 0, impressions: 100, positionSum: 500 }, // sans clic
      { requeteId: 2, clics: 5, impressions: 50, positionSum: 450 }, // position 9
      { requeteId: 3, clics: 5, impressions: 50, positionSum: 100 }, // position 2
      { requeteId: 4, clics: 0, impressions: 2, positionSum: 10 }, // sous le plancher
      { requeteId: 5, clics: 0, impressions: 30, positionSum: 150 }, // donnée personnelle
    ];
    const textes = new Map([
      [1, "comment automatiser les notes de frais"],
      [2, "choisir un outil ia pour sa pme"],
      [3, "definition de l intelligence artificielle"],
      [4, "requete rare"],
      [5, "Mme Durand demande une facture"],
    ]);
    expect(composerRequetesSearchConsole(groupes, textes)).toEqual([
      { requete: "comment automatiser les notes de frais", impressions: 100 },
      { requete: "choisir un outil ia pour sa pme", impressions: 50 },
    ]);
  });

  it("ignore un identifiant sans texte", () => {
    expect(
      composerRequetesSearchConsole(
        [{ requeteId: 9, clics: 0, impressions: 50, positionSum: 50 }],
        new Map(),
      ),
    ).toEqual([]);
  });
});

describe("lireRequetesSearchConsole : l'ingestion du pilotage est la seule condition de disponibilité", () => {
  it("rend null (indisponible) au build stub, sans requête", async () => {
    const p = prismaFake({ run: { jour: new Date() } });
    const r = await lireRequetesSearchConsole(typePrisma(p), {
      env: { DATABASE_URL: "postgresql://user@stub.invalid:5432/db" },
    });
    expect(r).toBeNull();
    expect(p.gscImportRun.findFirst).not.toHaveBeenCalled();
  });

  it("rend null quand aucun jour n'a été ingéré avec succès (null n'est pas 0)", async () => {
    const p = prismaFake({ run: null });
    expect(await lireRequetesSearchConsole(typePrisma(p), { env: {} })).toBeNull();
    expect(p.gscPageRequeteJour.groupBy).not.toHaveBeenCalled();
  });

  it("rend null si la table de l'ingestion n'existe pas encore (P2021)", async () => {
    const p = prismaFake();
    p.gscImportRun.findFirst.mockRejectedValueOnce({ code: "P2021" });
    expect(await lireRequetesSearchConsole(typePrisma(p), { env: {} })).toBeNull();
  });

  it("rend [] quand l'ingestion existe mais que la fenêtre est vide", async () => {
    const p = prismaFake({ run: { jour: new Date() }, groupes: [] });
    expect(await lireRequetesSearchConsole(typePrisma(p), { env: {} })).toEqual([]);
  });

  it("lit les requêtes de l'ingestion quand elle existe", async () => {
    const p = prismaFake({
      run: { jour: new Date("2026-11-20T00:00:00Z") },
      groupes: [{ requeteId: 1, _sum: { clics: 0, impressions: 20, positionSum: 100 } }],
      textes: [{ id: 1, texte: "comment automatiser les notes de frais" }],
    });
    expect(
      await lireRequetesSearchConsole(typePrisma(p), {
        env: {},
        maintenant: () => new Date("2026-11-28T10:00:00Z"),
      }),
    ).toEqual([{ requete: "comment automatiser les notes de frais", impressions: 20 }]);
  });
});

describe("enregistrerBesoins", () => {
  it("écrit une ligne nouvelle et rend son identifiant", async () => {
    const p = prismaFake();
    const r = await enregistrerBesoins(typeReserve(p), [
      ligne("Comment automatiser les notes de frais ?"),
    ]);
    expect(r).toMatchObject({ inseres: 1, ids: ["besoin-1"], ignorees: [] });
    expect(p.contenuBesoin.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        question: "Comment automatiser les notes de frais ?",
        source: "dirigeant-pme",
        statut: "nouveau",
        forceSignal: null,
      }),
    });
  });

  it("ne duplique pas une question déjà présente", async () => {
    const p = prismaFake({ existantes: ["comment automatiser les notes de frais"] });
    const r = await enregistrerBesoins(typeReserve(p), [
      ligne("Comment automatiser les notes de frais ?"),
    ]);
    expect(r.inseres).toBe(0);
    expect(p.contenuBesoin.create).not.toHaveBeenCalled();
    expect(r.ignorees[0]?.raison).toBe("doublon");
  });

  it("ne fait rien sans ligne", async () => {
    const p = prismaFake();
    expect(await enregistrerBesoins(typeReserve(p), [])).toEqual({
      inseres: 0,
      ids: [],
      ignorees: [],
    });
    expect(p.contenuBesoin.findMany).not.toHaveBeenCalled();
  });
});

// ── Passage R1 complet ──────────────────────────────────────────────────────

function modele(besoins: ReadonlyArray<unknown>) {
  const prompts: string[] = [];
  const appel: AppelModele = async (req) => {
    prompts.push(req.user);
    return { texte: JSON.stringify({ besoins }), coutUsd: 0.01 };
  };
  return { appel, prompts };
}

const besoinDirigeant = {
  question: "Comment automatiser les notes de frais dans une PME ?",
  source: "dirigeant-pme",
  sourceRef: "liste Will",
  intention: "information",
  profil: "pme",
  force: 4,
};

function dependances(
  over: Omit<Partial<DependancesAlimenterReserve>, "prisma"> = {},
  prismaOver: Parameters<typeof prismaFake>[0] = {},
) {
  const p = prismaFake(prismaOver);
  const d: DependancesAlimenterReserve = {
    prisma: p as unknown as DependancesAlimenterReserve["prisma"],
    appel: vi.fn().mockResolvedValue({ texte: JSON.stringify({ besoins: [] }), coutUsd: 0.01 }),
    urlCouvrante: () => null,
    questionsDirigeants: [
      {
        question: "Comment automatiser les notes de frais dans une PME ?",
        reference: "liste Will",
      },
    ],
    env: ALLUME,
    maintenant: () => new Date("2026-11-28T10:00:00Z"),
    ...over,
  };
  return { d, p };
}

describe("alimenterReserveBesoins", () => {
  it("éteint par défaut : aucun prompt, aucune écriture", async () => {
    const { d, p } = dependances({ env: {} });
    const r = await alimenterReserveBesoins(d);
    expect(r.arret).toBe("eteint");
    expect(d.appel).not.toHaveBeenCalled();
    expect(p.contenuBesoin.create).not.toHaveBeenCalled();
  });

  it("général allumé mais rôle « chercheur » éteint : aucun prompt, aucune écriture", async () => {
    const { d, p } = dependances({
      env: { CONTENT_CHAINE_EDITORIALE: "true", CONTENT_CHAINE_ROLE_CHERCHEUR: "" },
    });
    const r = await alimenterReserveBesoins(d);
    expect(r.arret).toBe("eteint");
    expect(d.appel).not.toHaveBeenCalled();
    expect(p.contenuBesoin.create).not.toHaveBeenCalled();
  });

  it("allumé : classe les questions de dirigeants et les écrit dans la réserve", async () => {
    const { appel } = modele([besoinDirigeant]);
    const { d, p } = dependances({ appel });
    const r = await alimenterReserveBesoins(d);
    expect(r.arret).toBe("termine");
    expect(r.besoins).toHaveLength(1);
    expect(r.inseres).toBe(1);
    expect(p.contenuBesoin.create).toHaveBeenCalledOnce();
    expect(r.sourcesIndisponibles).toEqual(
      expect.arrayContaining(["search-console", "demandes-agregees"]),
    );
  });

  it("thèmes agrégés éteints : ils n'entrent pas dans le prompt et sont annoncés indisponibles", async () => {
    const sortie = {
      ...besoinDirigeant,
      question: "formation des équipes à l'IA",
      source: "demandes-agregees",
      sourceRef: "formation des équipes à l'IA",
    };
    const { appel, prompts } = modele([sortie]);
    const { d } = dependances({
      appel,
      themesAgreges: [{ theme: "formation des équipes à l'IA", nombre: 7, sur: 20 }],
    });
    const r = await alimenterReserveBesoins(d);
    expect(prompts[0]).not.toContain("formation des équipes à l'IA");
    expect(prompts[0]).toContain("(aucun)");
    expect(r.besoins).toEqual([]);
    expect(r.rejetes).toEqual([
      { question: "formation des équipes à l'IA", raison: "source_introuvable" },
    ]);
    expect(r.sourcesIndisponibles).toContain("demandes-agregees");
  });

  it("thèmes agrégés allumés : ils entrent dans le prompt et alimentent la réserve", async () => {
    const sortie = {
      ...besoinDirigeant,
      question: "formation des équipes à l'IA",
      source: "demandes-agregees",
      sourceRef: "formation des équipes à l'IA",
    };
    const { appel, prompts } = modele([sortie]);
    const { d } = dependances({
      appel,
      env: { ...ALLUME, CONTENT_CHAINE_THEMES_AGREGES: "true" },
      themesAgreges: [{ theme: "formation des équipes à l'IA", nombre: 7, sur: 20 }],
    });
    const r = await alimenterReserveBesoins(d);
    expect(prompts[0]).toContain("formation des équipes à l'IA");
    expect(r.besoins).toHaveLength(1);
    expect(r.inseres).toBe(1);
    expect(r.sourcesIndisponibles).not.toContain("demandes-agregees");
  });

  it("la Search Console n'est utilisée que si l'ingestion a un jour réussi", async () => {
    const sortie = {
      ...besoinDirigeant,
      question: "comment automatiser les notes de frais",
      source: "search-console",
      sourceRef: "search-console",
    };
    const { appel, prompts } = modele([sortie]);
    const { d } = dependances(
      { appel },
      {
        run: { jour: new Date("2026-11-20T00:00:00Z") },
        groupes: [{ requeteId: 1, _sum: { clics: 0, impressions: 20, positionSum: 100 } }],
        textes: [{ id: 1, texte: "comment automatiser les notes de frais" }],
      },
    );
    const r = await alimenterReserveBesoins(d);
    expect(prompts[0]).toContain("comment automatiser les notes de frais");
    expect(r.besoins).toHaveLength(1);
    expect(r.sourcesIndisponibles).not.toContain("search-console");
  });

  it("sans ingestion, la Search Console est annoncée indisponible", async () => {
    const { d } = dependances();
    const r = await alimenterReserveBesoins(d);
    expect(r.sourcesIndisponibles).toContain("search-console");
  });
});
