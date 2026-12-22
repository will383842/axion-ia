/* eslint-disable @typescript-eslint/no-explicit-any -- faux client Prisma */
// @vitest-environment node
//
// Portée « maj-textes-lots » du semis : met à jour les SEULS textes des fiches des 4 lots
// déjà en base. Une ancienne image n'est jamais touchée, rien n'est créé, un second passage
// n'écrit rien, le mode à blanc n'écrit rien.

import { createRequire } from "node:module";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { IMAGES_MASQUEES } from "@/content/galerie/images-masquees";

const seed = createRequire(import.meta.url)(join(process.cwd(), "scripts", "seed-images.cjs")) as {
  seed: (
    db: unknown,
    portee?: string,
    opts?: { aBlanc?: boolean; sauvegardeSeule?: boolean },
  ) => Promise<void>;
  majTextesLots: (
    db: unknown,
    fiches: Entree[],
    opts?: {
      aBlanc?: boolean;
      sauvegardeSeule?: boolean;
      sauvegarde?: string;
      masquees?: Set<string>;
      lots?: Array<{ nom: string; fiches: unknown }>;
      journal?: { log: (m: string) => void; error: (m: string) => void };
    },
  ) => Promise<{
    total: number;
    lues: number;
    cachees: number;
    absentes: number;
    aModifier: number;
    modifiees: number;
    inchangees: number;
    restantes: number;
    erreurs: number;
  }>;
  lireFichesDesLots: () => Entree[];
  lireSlugsMasques: () => Set<string>;
  defautsDesLots: (fiches: unknown, lots?: Array<{ nom: string; fiches: unknown }>) => string[];
  lirePortee: (env?: Record<string, string>, argv?: string[]) => string;
  lireABlanc: (env?: Record<string, string>, argv?: string[]) => boolean;
};

type Entree = { slug: string; module: string; fiche: Record<string, any> };
const MUET = { log: () => undefined, error: () => undefined };
const LOTS = seed.lireFichesDesLots();
const DOSSIER = mkdtempSync(join(tmpdir(), "maj-textes-"));
let compteur = 0;
/** Un fichier de sauvegarde neuf par appel (jamais /tmp/sauvegarde-… du vrai chemin). */
const sauvegardeNeuve = () => join(DOSSIER, `sauvegarde-${++compteur}.json`);
/** Écrit un passage « comme le workflow » : sauvegarde dans un fichier de test, journal muet. */
const maj = (db: unknown, fiches: Entree[] = LOTS, options: Record<string, unknown> = {}) =>
  seed.majTextesLots(db, fiches, { journal: MUET, sauvegarde: sauvegardeNeuve(), ...options });
const clone = (e: Entree, fiche: Record<string, any>): Entree => ({
  ...e,
  fiche: { ...e.fiche, ...fiche },
});
afterEach(() => vi.restoreAllMocks());

const CHAMPS_TRADUCTION = [
  "title",
  "alt",
  "caption",
  "description",
  "aiSummary",
  "metaTitle",
  "metaDescription",
  "ogTitle",
  "ogDescription",
  "embedTitle",
  "faq",
];

/** Base en mémoire : une image + sa traduction fr par fiche des lots, plus une ancienne image. */
function fausseBase(
  options: {
    sansTraduction?: string[];
    sansImage?: string[];
    cachees?: Partial<Record<string, "inactive" | "supprimee" | "nonPubliee">>;
    echecTraductionNo?: number;
    ecritureSansEffet?: boolean;
  } = {},
) {
  let nbTraductionsEcrites = 0;
  let lectures = 0;
  const ecritures: Array<{ table: string; id: string | number; data: Record<string, unknown> }> =
    [];
  const creations: string[] = [];
  const images = new Map<string, any>();
  const traductions = new Map<string, any>();
  for (const e of LOTS) {
    if (options.sansImage?.includes(e.slug)) continue;
    const id = `img-${e.slug}`;
    images.set(e.slug, {
      id,
      slug: e.slug,
      keywordsPrimary: "ancien mot-clé",
      keywordsSecondary: ["ancien"],
      isActive: options.cachees?.[e.slug] !== "inactive",
      deletedAt: options.cachees?.[e.slug] === "supprimee" ? new Date() : null,
      updatedAt: new Date("2020-01-01"),
      width: e.fiche.width ?? 1,
      filePath: `images/${e.slug}.webp`,
    });
    if (options.sansTraduction?.includes(e.slug)) continue;
    traductions.set(id, {
      id: `tr-${e.slug}`,
      imageId: id,
      languageCode: "fr",
      isPublished: options.cachees?.[e.slug] !== "nonPubliee", // jamais modifiée par la portée
      slug: e.slug,
      ...Object.fromEntries(CHAMPS_TRADUCTION.map((c) => [c, `ancien ${c}`])),
    });
  }
  images.set("axion-ia-ancienne-image", {
    id: "img-ancienne",
    slug: "axion-ia-ancienne-image",
    keywordsPrimary: "intact",
    keywordsSecondary: null,
    isActive: true,
    deletedAt: null,
  });
  traductions.set("img-ancienne", {
    id: "tr-ancienne",
    imageId: "img-ancienne",
    languageCode: "fr",
    title: "Ancienne fiche",
    isPublished: true,
  });
  const lire = (ligne: any, select?: Record<string, boolean>) =>
    select
      ? Object.fromEntries(Object.keys(select).map((k) => [k, structuredClone(ligne[k])]))
      : structuredClone(ligne);
  const db: any = {
    ecritures,
    creations,
    images,
    traductions,
    get lectures() {
      return lectures;
    },
    /** Transaction : instantané, retour arrière complet si le corps lève. */
    $transaction: async (corps: (tx: unknown) => Promise<void>) => {
      const sImages = structuredClone([...images.entries()]);
      const sTrad = structuredClone([...traductions.entries()]);
      const nEcr = ecritures.length;
      try {
        await corps(db);
      } catch (e) {
        images.clear();
        traductions.clear();
        for (const [k, v] of sImages) images.set(k, v);
        for (const [k, v] of sTrad) traductions.set(k, v);
        ecritures.length = nEcr;
        throw e;
      }
    },
    imageAsset: {
      findUnique: async ({ where, select }: any) => {
        lectures++;
        const l = images.get(where.slug);
        return l ? lire(l, select) : null;
      },
      update: async ({ where, data }: any) => {
        const l = [...images.values()].find((i) => i.id === where.id);
        ecritures.push({ table: "imageAsset", id: where.id, data });
        if (!options.ecritureSansEffet) Object.assign(l, data);
      },
      create: async () => {
        creations.push("imageAsset");
      },
      upsert: async () => {
        creations.push("imageAsset.upsert");
      },
    },
    imageAssetTranslation: {
      findUnique: async ({ where, select }: any) => {
        const l = traductions.get(where.imageId_languageCode.imageId);
        return l ? lire(l, select) : null;
      },
      update: async ({ where, data }: any) => {
        const l = [...traductions.values()].find((t) => t.id === where.id);
        if (options.echecTraductionNo && ++nbTraductionsEcrites === options.echecTraductionNo) {
          throw new Error("panne simulée");
        }
        ecritures.push({ table: "translation", id: where.id, data });
        if (!options.ecritureSansEffet) Object.assign(l, data);
      },
      create: async () => {
        creations.push("translation");
      },
      upsert: async () => {
        creations.push("translation.upsert");
      },
    },
  };
  return db;
}

describe("portée « maj-textes-lots »", () => {
  it("est reconnue par --portee= et par l'environnement ; le mode à blanc se lit à part", () => {
    expect(seed.lirePortee({}, ["--portee=maj-textes-lots"])).toBe("maj-textes-lots");
    expect(seed.lirePortee({ SEED_PORTEE: "maj-textes-lots" }, [])).toBe("maj-textes-lots");
    expect(seed.lirePortee({}, [])).toBe("toutes");
    expect(() => seed.lirePortee({}, ["--portee=maj"])).toThrow(/portée inconnue/);
    expect(seed.lireABlanc({}, ["--a-blanc"])).toBe(true);
    expect(seed.lireABlanc({ SEED_A_BLANC: "true" }, [])).toBe(true);
    expect(seed.lireABlanc({}, [])).toBe(false);
  });

  it("ne vise que les 68 fiches des 4 lots (pas Williams)", () => {
    expect(LOTS).toHaveLength(68);
    const williams = JSON.parse(
      readFileSync(join(process.cwd(), "docs/image-bank/williams/fiches.json"), "utf8"),
    ) as Array<{ slug: string }>;
    const slugs = new Set(LOTS.map((e) => e.slug));
    expect(williams.filter((w) => slugs.has(w.slug))).toEqual([]);
  });

  it("met à jour les seuls textes : jamais isPublished, dimensions, chemins ni ancienne image", async () => {
    const db = fausseBase();
    const bilan = await maj(db);
    expect(bilan).toMatchObject({
      total: 68,
      aModifier: 68,
      modifiees: 68,
      restantes: 0,
      erreurs: 0,
    });
    const permis = new Set([
      ...CHAMPS_TRADUCTION,
      "keywordsPrimary",
      "keywordsSecondary",
      "updatedAt",
    ]);
    for (const w of db.ecritures) {
      expect(Object.keys(w.data).filter((k) => !permis.has(k))).toEqual([]);
    }
    // Les champs hors texte sont intacts.
    for (const t of db.traductions.values()) {
      if (t.imageId !== "img-ancienne") expect(t.isPublished).toBe(true);
    }
    for (const i of db.images.values()) {
      if (i.id !== "img-ancienne") {
        expect(i.isActive).toBe(true);
        expect(i.filePath).toBe(`images/${i.slug}.webp`);
      }
    }
    // Une ancienne image n'est ni lue en écriture ni modifiée.
    expect(db.ecritures.filter((w: any) => /ancienne/.test(String(w.id)))).toEqual([]);
    expect(db.images.get("axion-ia-ancienne-image").keywordsPrimary).toBe("intact");
    expect(db.traductions.get("img-ancienne").title).toBe("Ancienne fiche");
    // Les textes du dépôt sont bien en base, y compris la FAQ à 4 questions de banque-2026-12.
    const e = LOTS.find((x) => x.slug === "axion-ia-assistant-ia-bras-droit-dirigeant")!;
    const tr = db.traductions.get("img-axion-ia-assistant-ia-bras-droit-dirigeant");
    expect(tr.title).toBe(e.fiche.title);
    expect(tr.faq).toEqual(e.fiche.faq);
    expect(db.images.get(e.slug).keywordsPrimary).toBe(e.fiche.keywordsPrimary);
  });

  it("2e passage : 0 écriture, toutes les fiches déjà à jour", async () => {
    const db = fausseBase();
    await maj(db);
    const avant = db.ecritures.length;
    const bilan = await maj(db);
    expect(db.ecritures.length).toBe(avant);
    expect(bilan).toMatchObject({ aModifier: 0, modifiees: 0, inchangees: 68, erreurs: 0 });
  });

  it("à blanc : compte les fiches à modifier mais n'écrit rien", async () => {
    const db = fausseBase();
    const bilan = await maj(db, LOTS, { aBlanc: true });
    expect(db.ecritures).toEqual([]);
    expect(bilan).toMatchObject({ aModifier: 68, modifiees: 0 });
  });

  it("ne réécrit qu'une fiche changée, et que ses champs changés (ordre des clés de la FAQ ignoré)", async () => {
    const db = fausseBase();
    await maj(db);
    const avant = db.ecritures.length;
    const slug = LOTS[0]!.slug;
    const tr = db.traductions.get(`img-${slug}`);
    tr.alt = "texte modifié à la main en base";
    // jsonb ne garde pas l'ordre des clés : ce n'est pas un écart.
    tr.faq = tr.faq.map((q: any) => ({ reponse: q.reponse, question: q.question }));
    const bilan = await maj(db);
    expect(bilan.modifiees).toBe(1);
    const ecrit = db.ecritures.slice(avant);
    // La traduction change seule : `alt` + la date de l'image (page, JSON-LD, plan d'images).
    expect(ecrit.map((w: any) => [w.table, Object.keys(w.data)])).toEqual([
      ["imageAsset", ["updatedAt"]],
      ["translation", ["alt"]],
    ]);
  });

  it("ne crée rien : image ou traduction fr absente = ignorée", async () => {
    const [a, b] = [LOTS[0]!.slug, LOTS[1]!.slug];
    const db = fausseBase({ sansImage: [a], sansTraduction: [b] });
    const bilan = await maj(db);
    expect(db.creations).toEqual([]);
    expect(bilan.absentes).toBe(2);
    expect(bilan.modifiees).toBe(66);
  });

  it("seed(…, « maj-textes-lots ») n'utilise ni upsert ni création, et ne lit pas les anciennes images", async () => {
    const db = fausseBase();
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.stubEnv("SEED_SAUVEGARDE", sauvegardeNeuve());
    await seed.seed(db, "maj-textes-lots", { aBlanc: false });
    vi.unstubAllEnvs();
    expect(db.creations).toEqual([]);
    expect(db.ecritures.length).toBeGreaterThan(0);
    expect(db.images.get("axion-ia-ancienne-image").keywordsPrimary).toBe("intact");
  });

  it("le workflow propose la portée, sans enrichissement ni nettoyage disque, et passe --a-blanc", () => {
    const y = readFileSync(join(process.cwd(), ".github/workflows/image-bank-seed.yml"), "utf8");
    expect(y).toContain('options: ["toutes", "nouvelles-seulement", "maj-textes-lots"]');
    expect(y).toMatch(
      /Libérer espace disque Hetzner\s*\n\s*if: inputs\.portee != 'nouvelles-seulement' && inputs\.portee != 'maj-textes-lots'/,
    );
    expect(y).toContain("--portee=$PORTEE $A_BLANC");
    expect(y).toContain("A_BLANC: ${{ inputs.dry_run == 'true' && '--a-blanc' || '' }}");
    // Le dry run historique des deux autres portées ne lance toujours rien.
    expect(y).toContain("if: inputs.dry_run != 'true' || inputs.portee == 'maj-textes-lots'");
  });
});

// ─── Garde-fous : chacun a son test, qui rougit sans lui ─────────────────────────────

const REFUS = /REFUS/;
/** Le passage est refusé en entier : aucune lecture, aucune écriture, aucun fichier. */
async function refuse(fiches: Entree[], options: Record<string, unknown> = {}) {
  const db = fausseBase();
  const sauvegarde = sauvegardeNeuve();
  await expect(maj(db, fiches, { sauvegarde, ...options })).rejects.toThrow(REFUS);
  expect(db.lectures).toBe(0);
  expect(db.ecritures).toEqual([]);
  expect(existsSync(sauvegarde)).toBe(false);
}
const avecFiche0 = (fiche: Record<string, any>) => [clone(LOTS[0]!, fiche), ...LOTS.slice(1)];

describe("maj-textes-lots : tout valider avant la première écriture", () => {
  it("les 68 fiches du dépôt n'ont aucun défaut", () => {
    expect(seed.defautsDesLots(LOTS, [{ nom: "lot", fiches: LOTS }])).toEqual([]);
  });

  it("lot absent : refus, rien n'est lu ni écrit", async () => {
    await refuse(LOTS, {
      lots: [
        { nom: "banque-x", fiches: null },
        { nom: "ok", fiches: LOTS },
      ],
    });
  });

  it("lot vide : refus", async () => {
    await refuse(LOTS, {
      lots: [
        { nom: "banque-x", fiches: [] },
        { nom: "ok", fiches: LOTS },
      ],
    });
  });

  it("aucune fiche du tout : refus", async () => {
    await refuse([]);
  });

  it("slug manquant, vide ou en double : refus", async () => {
    await refuse([{ ...LOTS[0]!, slug: "" }, ...LOTS.slice(1)]);
    await refuse([{ ...LOTS[0]!, slug: undefined as unknown as string }, ...LOTS.slice(1)]);
    await refuse([...LOTS, LOTS[0]!]);
  });

  it.each([
    ["metaTitle", undefined],
    ["description", undefined],
    ["alt", ""],
    ["caption", "   "],
    ["embedTitle", null],
    ["keywordsPrimary", ""],
  ])("champ « %s » vide ou absent : refus", async (champ, valeur) => {
    await refuse(avecFiche0({ [champ]: valeur }));
  });

  it("champ du mauvais type : refus", async () => {
    await refuse(avecFiche0({ title: 42 }));
    await refuse(avecFiche0({ keywordsSecondary: "un seul mot-clé" }));
    await refuse(avecFiche0({ keywordsSecondary: [] }));
    await refuse(avecFiche0({ keywordsSecondary: ["ok", 3] }));
  });

  it("longueur de colonne dépassée : refus (255, 500)", async () => {
    await refuse(avecFiche0({ metaDescription: "a".repeat(256) }));
    await refuse(avecFiche0({ caption: "a".repeat(501) }));
  });

  it("forme de la FAQ : vide, clés autres que question/reponse, réponse vide : refus", async () => {
    await refuse(avecFiche0({ faq: [] }));
    await refuse(avecFiche0({ faq: undefined }));
    await refuse(avecFiche0({ faq: [{ question: "Q ?", answer: "R" }] }));
    await refuse(avecFiche0({ faq: [{ question: "Q ?", reponse: "" }] }));
    await refuse(avecFiche0({ faq: [{ question: "Q ?", reponse: "R", extra: "x" }] }));
    await refuse(avecFiche0({ faq: "texte" }));
  });

  it("un seul défaut parmi 68 fiches refuse les 67 autres", async () => {
    const db = fausseBase();
    const fiches = [...LOTS.slice(0, 67), clone(LOTS[67]!, { alt: "" })];
    await expect(maj(db, fiches)).rejects.toThrow(REFUS);
    expect(db.ecritures).toEqual([]);
  });

  it("n'écrit jamais null ni vide, même sur une base aux valeurs vides", async () => {
    const db = fausseBase();
    await maj(db);
    for (const w of db.ecritures) {
      for (const [champ, v] of Object.entries(w.data)) {
        if (champ === "updatedAt") continue;
        expect(v, champ).not.toBeNull();
        expect(v, champ).not.toBeUndefined();
        expect(v, champ).not.toBe("");
        expect(Array.isArray(v) ? v.length : 1, champ).toBeGreaterThan(0);
      }
    }
  });
});

describe("maj-textes-lots : les fiches cachées ne sont pas touchées", () => {
  it.each([
    ["isActive faux", "inactive"],
    ["deletedAt rempli", "supprimee"],
    ["traduction non publiée", "nonPubliee"],
  ] as const)("%s : sautée et comptée à part", async (_nom, cas) => {
    const slug = LOTS[3]!.slug;
    const db = fausseBase({ cachees: { [slug]: cas } });
    const bilan = await maj(db);
    expect(bilan).toMatchObject({ total: 68, cachees: 1, aModifier: 67, modifiees: 67 });
    expect(db.ecritures.filter((w: any) => String(w.id).includes(slug))).toEqual([]);
    expect(db.traductions.get(`img-${slug}`).title).toBe("ancien title");
  });

  it("un slug de images-masquees.ts est sauté, quel que soit l'état de la ligne", async () => {
    const slug = LOTS[5]!.slug;
    const db = fausseBase();
    const bilan = await maj(db, LOTS, { masquees: new Set([slug]) });
    expect(bilan).toMatchObject({ cachees: 1, modifiees: 67 });
    expect(db.ecritures.filter((w: any) => String(w.id).includes(slug))).toEqual([]);
  });

  it("la liste lue dans images-masquees.ts est exactement IMAGES_MASQUEES", () => {
    expect([...seed.lireSlugsMasques()].sort()).toEqual(IMAGES_MASQUEES.map((m) => m.slug).sort());
  });
});

describe("maj-textes-lots : essai à blanc, sauvegarde, transaction", () => {
  it("à blanc : affiche avant → après de chaque champ, n'écrit rien, ne crée aucun fichier", async () => {
    const db = fausseBase();
    const lignes: string[] = [];
    const sauvegarde = sauvegardeNeuve();
    await maj(db, [LOTS[0]!], {
      aBlanc: true,
      sauvegarde,
      journal: { log: (m: string) => lignes.push(m), error: () => undefined },
    });
    const texte = lignes.join("\n");
    expect(texte).toContain(`title : "ancien title" → ${JSON.stringify(LOTS[0]!.fiche.title)}`);
    expect(texte).toContain(`keywordsPrimary : "ancien mot-clé" → `);
    for (const c of CHAMPS_TRADUCTION) expect(texte).toContain(`${c} : `);
    expect(db.ecritures).toEqual([]);
    expect(existsSync(sauvegarde)).toBe(false);
  });

  it("les valeurs d'avant sont dans un fichier JSON AVANT la première écriture", async () => {
    const db = fausseBase();
    const sauvegarde = sauvegardeNeuve();
    let vuAvantEcriture: any = null;
    const update = db.imageAsset.update;
    db.imageAsset.update = async (a: any) => {
      vuAvantEcriture ??= existsSync(sauvegarde)
        ? JSON.parse(readFileSync(sauvegarde, "utf8"))
        : "absent";
      return update(a);
    };
    await maj(db, LOTS, { sauvegarde });
    expect(vuAvantEcriture).not.toBe("absent");
    expect(vuAvantEcriture.fiches).toHaveLength(68);
    const f = vuAvantEcriture.fiches[0];
    expect(f.slug).toBe(LOTS[0]!.slug);
    expect(f.avant.traduction.title).toBe("ancien title");
    expect(f.avant.traduction.faq).toBe("ancien faq");
    expect(f.avant.image.keywordsPrimary).toBe("ancien mot-clé");
  });

  it("--sauvegarde-seule : écrit le fichier, aucune écriture en base", async () => {
    const db = fausseBase();
    const sauvegarde = sauvegardeNeuve();
    await maj(db, LOTS, { sauvegarde, sauvegardeSeule: true });
    expect(db.ecritures).toEqual([]);
    expect(JSON.parse(readFileSync(sauvegarde, "utf8")).fiches).toHaveLength(68);
  });

  it("sauvegarde impossible à écrire : aucune écriture en base", async () => {
    const db = fausseBase();
    await expect(
      maj(db, LOTS, { sauvegarde: join(DOSSIER, "dossier-absent", "s.json") }),
    ).rejects.toThrow();
    expect(db.ecritures).toEqual([]);
  });

  it("transaction : la panne d'une écriture annule TOUTES les fiches", async () => {
    const db = fausseBase({ echecTraductionNo: 10 });
    const bilan = await maj(db);
    expect(bilan).toMatchObject({ modifiees: 0, erreurs: 1 });
    expect(db.ecritures).toEqual([]);
    for (const t of db.traductions.values()) {
      if (t.imageId !== "img-ancienne") expect(t.title).toBe("ancien title");
    }
  });

  it("relecture : une écriture sans effet annule la transaction", async () => {
    const db = fausseBase({ ecritureSansEffet: true });
    const bilan = await maj(db);
    expect(bilan.modifiees).toBe(0);
    expect(bilan.restantes).toBeGreaterThan(0);
    expect(bilan.erreurs).toBe(1);
    expect(db.ecritures).toEqual([]);
  });

  it("une image dont la traduction change seule voit son updatedAt avancer", async () => {
    const db = fausseBase();
    await maj(db);
    const slug = LOTS[0]!.slug;
    db.images.get(slug).updatedAt = new Date("2020-01-01");
    db.traductions.get(`img-${slug}`).alt = "autre";
    await maj(db);
    expect(db.images.get(slug).updatedAt.getFullYear()).toBeGreaterThanOrEqual(2026);
  });

  it("client sans $transaction : refus avant toute écriture", async () => {
    const db = fausseBase();
    delete (db as any).$transaction;
    await expect(maj(db)).rejects.toThrow(REFUS);
    expect(db.ecritures).toEqual([]);
  });
});

describe("maj-textes-lots : sortie du script", () => {
  const sortie = async (db: unknown, env: Record<string, string> = {}) => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const exit = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
    for (const [k, v] of Object.entries({ SEED_SAUVEGARDE: sauvegardeNeuve(), ...env })) {
      vi.stubEnv(k, v);
    }
    try {
      await seed.seed(db, "maj-textes-lots", { aBlanc: false });
    } finally {
      vi.unstubAllEnvs();
    }
    return exit.mock.calls.map((c) => c[0]);
  };

  it("passage normal : sortie 0 (aucun process.exit)", async () => {
    expect(await sortie(fausseBase())).toEqual([]);
  });

  it("rien lu en base : sortie 1", async () => {
    const db = fausseBase({ sansImage: LOTS.map((e) => e.slug) });
    expect(await sortie(db)).toContain(1);
    expect(db.ecritures).toEqual([]);
  });

  it("lot vide dans le fichier : sortie 1, aucune écriture", async () => {
    const vide = join(DOSSIER, "vide.json");
    writeFileSync(vide, "[]");
    const db = fausseBase();
    expect(await sortie(db, { SEED_FICHES_FILE: vide })).toContain(1);
    expect(db.lectures).toBe(0);
    expect(db.ecritures).toEqual([]);
  });

  it("le fichier de lot est illisible : sortie 1, aucune écriture", async () => {
    const casse = join(DOSSIER, "casse.json");
    writeFileSync(casse, "{ pas du json");
    const db = fausseBase();
    expect(await sortie(db, { SEED_FICHES_FILE: casse })).toContain(1);
    expect(db.ecritures).toEqual([]);
  });

  it("n'affiche plus « 133 images » pour cette portée", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
    vi.stubEnv("SEED_SAUVEGARDE", sauvegardeNeuve());
    await seed.seed(fausseBase(), "maj-textes-lots", { aBlanc: true });
    vi.unstubAllEnvs();
    expect(log.mock.calls.flat().join("\n")).not.toMatch(/133/);
  });

  it("le workflow sauvegarde et publie les valeurs d'avant AVANT l'écriture", () => {
    const y = readFileSync(join(process.cwd(), ".github/workflows/image-bank-seed.yml"), "utf8");
    const sauvegarde = y.indexOf("--portee=maj-textes-lots --sauvegarde-seule");
    const publication = y.indexOf("actions/upload-artifact@v7");
    const ecriture = y.indexOf("--portee=$PORTEE $A_BLANC");
    expect(sauvegarde).toBeGreaterThan(0);
    expect(publication).toBeGreaterThan(sauvegarde);
    expect(ecriture).toBeGreaterThan(publication);
    expect(y).toContain("name: sauvegarde-maj-textes-lots");
    expect(y).toContain("src/content/galerie/images-masquees.ts");
  });
});
