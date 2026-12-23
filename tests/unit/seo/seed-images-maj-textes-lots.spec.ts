/* eslint-disable @typescript-eslint/no-explicit-any -- faux client Prisma */
// @vitest-environment node
//
// Portée « maj-textes-lots » du semis : met à jour les SEULS textes des fiches des 4 lots
// déjà en base. Une ancienne image n'est jamais touchée, rien n'est créé, un second passage
// n'écrit rien, le mode à blanc n'écrit rien. Un texte retouché à la main n'est jamais écrasé,
// et le retour arrière (`--retablir=`) remet les textes d'avant.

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
    opts?: { aBlanc?: boolean; sauvegardeSeule?: boolean; retablir?: string | null },
  ) => Promise<void>;
  retablirTextesLots: (
    db: unknown,
    fichier: string,
    opts?: { aBlanc?: boolean; nullJson?: unknown; journal?: typeof MUET },
  ) => Promise<Record<string, number>>;
  lireRetablir: (argv?: string[]) => string | null;
  empreinteTexte: (valeur: unknown) => string;
  CHAMPS_TEXTE: string[];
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
    retouchees: number;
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
const N = LOTS.length;
/** Lot facultatif : ses fiches arrivent avec la PR #4506. */
const LOT_CAS_LOGOS = existsSync(
  join(process.cwd(), "docs/image-bank/banque-cas-logos-2026-12/fiches.json"),
);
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

/** Les « anciens textes du dépôt » de la base en mémoire, lus par le script comme le vrai fichier. */
const ANCIENS: Record<string, unknown> = {
  ...Object.fromEntries(CHAMPS_TRADUCTION.map((c) => [c, `ancien ${c}`])),
  keywordsPrimary: "ancien mot-clé",
  keywordsSecondary: ["ancien"],
};
process.env.SEED_ANCIENS_TEXTES = join(DOSSIER, "anciens-textes.json");
writeFileSync(
  process.env.SEED_ANCIENS_TEXTES,
  JSON.stringify(
    Object.fromEntries(
      LOTS.map((e) => [
        e.slug,
        Object.fromEntries(Object.entries(ANCIENS).map(([c, v]) => [c, [seed.empreinteTexte(v)]])),
      ]),
    ),
  ),
);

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
      updatedAt: new Date("2020-02-02"),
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
  const memeValeur = (x: any, y: any) =>
    x instanceof Date && y instanceof Date ? x.getTime() === y.getTime() : x === y;
  /** Comme Prisma : applique tout le `where`, et `updatedAt` avance s'il n'est pas donné. */
  const ecrire = (table: string, lignes: Map<string, any>, { where, data }: any) => {
    const visees = [...lignes.values()].filter((l) =>
      Object.entries(where).every(([c, v]) => memeValeur(l[c], v)),
    );
    for (const l of visees) {
      ecritures.push({ table, id: l.id, data });
      if (!options.ecritureSansEffet) Object.assign(l, { updatedAt: new Date() }, data);
    }
    return { count: visees.length };
  };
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
      updateMany: async (q: any) => ecrire("imageAsset", images, q),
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
      updateMany: async (q: any) => {
        if (options.echecTraductionNo && ++nbTraductionsEcrites === options.echecTraductionNo) {
          throw new Error("panne simulée");
        }
        return ecrire("translation", traductions, q);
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
    expect(seed.lirePortee({}, [])).toBe("nouvelles-seulement");
    expect(() => seed.lirePortee({}, ["--portee=maj"])).toThrow(/portée inconnue/);
    expect(seed.lireABlanc({}, ["--a-blanc"])).toBe(true);
    expect(seed.lireABlanc({ SEED_A_BLANC: "true" }, [])).toBe(true);
    expect(seed.lireABlanc({}, [])).toBe(false);
  });

  it("ne vise que les fiches des lots (pas Williams) : 68, plus 8 si le lot #4506 est là", () => {
    expect(LOTS).toHaveLength(68 + (LOT_CAS_LOGOS ? 8 : 0));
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
      total: N,
      aModifier: N,
      modifiees: N,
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
    expect(bilan).toMatchObject({ aModifier: 0, modifiees: 0, inchangees: N, erreurs: 0 });
  });

  it("à blanc : compte les fiches à modifier mais n'écrit rien", async () => {
    const db = fausseBase();
    const bilan = await maj(db, LOTS, { aBlanc: true });
    expect(db.ecritures).toEqual([]);
    expect(bilan).toMatchObject({ aModifier: N, modifiees: 0 });
  });

  it("ne réécrit qu'une fiche changée, et que ses champs changés (ordre des clés de la FAQ ignoré)", async () => {
    const db = fausseBase();
    await maj(db);
    const avant = db.ecritures.length;
    const slug = LOTS[0]!.slug;
    const tr = db.traductions.get(`img-${slug}`);
    tr.alt = "ancien alt";
    // jsonb ne garde pas l'ordre des clés : ce n'est pas un écart.
    tr.faq = tr.faq.map((q: any) => ({ reponse: q.reponse, question: q.question }));
    const bilan = await maj(db);
    expect(bilan.modifiees).toBe(1);
    const ecrit = db.ecritures.slice(avant);
    // La traduction change seule : `alt` + la date de l'image (page, JSON-LD, plan d'images).
    expect(ecrit.map((w: any) => [w.table, Object.keys(w.data)])).toEqual([
      ["imageAsset", ["updatedAt"]],
      ["translation", ["alt", "updatedAt"]],
    ]);
  });

  it("ne crée rien : image ou traduction fr absente = ignorée", async () => {
    const [a, b] = [LOTS[0]!.slug, LOTS[1]!.slug];
    const db = fausseBase({ sansImage: [a], sansTraduction: [b] });
    const bilan = await maj(db);
    expect(db.creations).toEqual([]);
    expect(bilan.absentes).toBe(2);
    expect(bilan.modifiees).toBe(N - 2);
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
    expect(y).toMatch(/portee:[\s\S]*?options: \[[^\]]*"maj-textes-lots"/);
    // Enrichissement et nettoyage disque : portée « toutes » seulement.
    expect(y).toMatch(/Libérer espace disque Hetzner\s*\n\s*if: inputs\.portee == 'toutes'/);
    expect(y).toContain("--portee=$PORTEE $A_BLANC");
    expect(y).toContain("A_BLANC: ${{ inputs.dry_run == 'true' && '--a-blanc' || '' }}");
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
  it("les fiches du dépôt n'ont aucun défaut", () => {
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

  it("un seul défaut refuse toutes les autres fiches", async () => {
    const db = fausseBase();
    const fiches = [...LOTS.slice(0, N - 1), clone(LOTS[N - 1]!, { alt: "" })];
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
    expect(bilan).toMatchObject({ total: N, cachees: 1, aModifier: N - 1, modifiees: N - 1 });
    expect(db.ecritures.filter((w: any) => String(w.id).includes(slug))).toEqual([]);
    expect(db.traductions.get(`img-${slug}`).title).toBe("ancien title");
  });

  it("un slug de images-masquees.ts est sauté, quel que soit l'état de la ligne", async () => {
    const slug = LOTS[5]!.slug;
    const db = fausseBase();
    const bilan = await maj(db, LOTS, { masquees: new Set([slug]) });
    expect(bilan).toMatchObject({ cachees: 1, modifiees: N - 1 });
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
    const update = db.imageAsset.updateMany;
    db.imageAsset.updateMany = async (a: any) => {
      vuAvantEcriture ??= existsSync(sauvegarde)
        ? JSON.parse(readFileSync(sauvegarde, "utf8"))
        : "absent";
      return update(a);
    };
    await maj(db, LOTS, { sauvegarde });
    expect(vuAvantEcriture).not.toBe("absent");
    expect(vuAvantEcriture.fiches).toHaveLength(N);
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
    expect(JSON.parse(readFileSync(sauvegarde, "utf8")).fiches).toHaveLength(N);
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
    db.traductions.get(`img-${slug}`).alt = "ancien alt";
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

describe("maj-textes-lots : un texte retouché à la main n'est jamais écrasé", () => {
  const slug = LOTS[0]!.slug;
  const etat = (db: any) =>
    structuredClone([[...db.images.entries()], [...db.traductions.entries()]]);

  it("retouche d'un champ de la traduction : fiche entière sautée et comptée à part", async () => {
    const db = fausseBase();
    db.traductions.get(`img-${slug}`).title = "Titre corrigé à la main";
    const lignes: string[] = [];
    const sauvegarde = sauvegardeNeuve();
    const bilan = await maj(db, LOTS, {
      sauvegarde,
      journal: { log: (m: string) => lignes.push(m), error: () => undefined },
    });
    expect(bilan).toMatchObject({ retouchees: 1, aModifier: N - 1, modifiees: N - 1, erreurs: 0 });
    expect(db.traductions.get(`img-${slug}`)).toMatchObject({
      title: "Titre corrigé à la main",
      alt: "ancien alt",
    });
    expect(db.images.get(slug).keywordsPrimary).toBe("ancien mot-clé");
    expect(lignes.join("\n")).toMatch(new RegExp(`${slug} \\(retouchée à la main.*title\\)`));
    expect(readFileSync(sauvegarde, "utf8")).not.toContain(slug);
  });

  it("retouche des mots-clés de l'image : fiche sautée aussi", async () => {
    const db = fausseBase();
    db.images.get(slug).keywordsSecondary = ["mot-clé choisi à la main"];
    expect(await maj(db)).toMatchObject({ retouchees: 1, modifiees: N - 1 });
    expect(db.traductions.get(`img-${slug}`).title).toBe("ancien title");
  });

  it("à blanc : la retouche est comptée à part, pas dans « à modifier »", async () => {
    const db = fausseBase();
    db.traductions.get(`img-${slug}`).faq = [{ question: "À moi ?", reponse: "Oui." }];
    expect(await maj(db, LOTS, { aBlanc: true })).toMatchObject({
      retouchees: 1,
      aModifier: N - 1,
    });
  });

  it.each([
    ["l'image", (db: any) => Object.assign(db.images.get(slug), { updatedAt: new Date() })],
    [
      "la traduction",
      (db: any) =>
        Object.assign(db.traductions.get(`img-${slug}`), {
          alt: "alt retouché pendant le passage",
          updatedAt: new Date(),
        }),
    ],
  ])("verrou : %s modifiée entre la lecture et l'écriture annule tout", async (_nom, retoucher) => {
    const db = fausseBase();
    const transaction = db.$transaction;
    let attendu: unknown;
    db.$transaction = async (corps: any) => {
      retoucher(db);
      attendu = etat(db);
      return transaction(corps);
    };
    const erreurs: string[] = [];
    const bilan = await maj(db, LOTS, {
      journal: { log: () => undefined, error: (m: string) => erreurs.push(m) },
    });
    expect(bilan).toMatchObject({ modifiees: 0, erreurs: 1 });
    expect(erreurs.join()).toContain("modifiée entre-temps");
    expect(etat(db)).toEqual(attendu);
  });

  it("liste des anciens textes absente ou vide : refus avant toute lecture", async () => {
    const db = fausseBase();
    const vide = join(DOSSIER, "anciens-vide.json");
    writeFileSync(vide, "{}");
    vi.stubEnv("SEED_ANCIENS_TEXTES", vide);
    await expect(maj(db)).rejects.toThrow(REFUS);
    vi.unstubAllEnvs();
    expect(db.lectures).toBe(0);
  });

  it("anciens-textes.json connaît tous les textes actuels et le premier texte semé", () => {
    const anciens = JSON.parse(
      readFileSync(join(process.cwd(), "docs/image-bank/anciens-textes.json"), "utf8"),
    ) as Record<string, Record<string, string[]>>;
    const manquants = LOTS.flatMap((e) =>
      seed.CHAMPS_TEXTE.filter(
        (c) => !anciens[e.slug]?.[c]?.includes(seed.empreinteTexte(e.fiche[c])),
      ).map((c) => `${e.slug} · ${c}`),
    );
    expect(manquants, "lancer : node scripts/image-bank/anciens-textes.cjs").toEqual([]);
    // Texte d'avant #4498, semé en base par #4453.
    expect(anciens["axion-ia-journee-ia-audit-formation-entreprise"]!.title).toContain(
      seed.empreinteTexte("Journée IA : un audit le matin, vos équipes formées l'après-midi"),
    );
  });

  it("une FAQ vidée à la main n'est jamais réécrite, avec la vraie liste des anciens textes", async () => {
    const anciens = JSON.parse(
      readFileSync(join(process.cwd(), "docs/image-bank/anciens-textes.json"), "utf8"),
    );
    for (const vide of [null, []]) {
      const db = fausseBase();
      for (const e of LOTS) {
        const { keywordsPrimary, keywordsSecondary, ...textes } = structuredClone(e.fiche);
        Object.assign(db.images.get(e.slug), { keywordsPrimary, keywordsSecondary });
        Object.assign(db.traductions.get(`img-${e.slug}`), textes, { faq: vide });
      }
      expect(await maj(db, LOTS, { anciens })).toMatchObject({ retouchees: N, modifiees: 0 });
      expect(db.ecritures).toEqual([]);
    }
  });

  it("aucune empreinte de valeur vide dans anciens-textes.json", () => {
    const anciens = JSON.parse(
      readFileSync(join(process.cwd(), "docs/image-bank/anciens-textes.json"), "utf8"),
    ) as Record<string, Record<string, string[]>>;
    const vides = [null, [], ""].map((v) => seed.empreinteTexte(v));
    const fautes = Object.entries(anciens).flatMap(([slug, champs]) =>
      Object.entries(champs)
        .filter(([, es]) => es.some((e) => vides.includes(e)))
        .map(([c]) => `${slug} · ${c}`),
    );
    expect(fautes).toEqual([]);
  });

  it("le workflow copie anciens-textes.json à côté du script", () => {
    const y = readFileSync(join(process.cwd(), ".github/workflows/image-bank-seed.yml"), "utf8");
    expect(y).toContain("docker cp /tmp/anciens-textes.json '$CONTAINER':/tmp/anciens-textes.json");
  });
});

describe("maj-textes-lots : retour arrière (--retablir)", () => {
  const [a, b] = [LOTS[0]!.slug, LOTS[1]!.slug];
  const etat = (db: any) =>
    structuredClone([[...db.images.entries()], [...db.traductions.entries()]]);
  const retablir = (db: unknown, fichier: string, options: Record<string, unknown> = {}) =>
    seed.retablirTextesLots(db, fichier, { journal: MUET, ...options });
  /** Base mise à jour par la portée, son état d'avant et sa sauvegarde. */
  async function apresPassage() {
    const db = fausseBase();
    const avant = etat(db);
    const sauvegarde = sauvegardeNeuve();
    await maj(db, LOTS, { sauvegarde });
    return { db, avant, sauvegarde };
  }

  it("remet textes et dates d'avant ; un 2e passage n'écrit rien", async () => {
    const { db, avant, sauvegarde } = await apresPassage();
    expect(etat(db)).not.toEqual(avant);
    expect(await retablir(db, sauvegarde)).toMatchObject({ total: N, retablies: N, erreurs: 0 });
    expect(etat(db)).toEqual(avant);
    const n = db.ecritures.length;
    expect(await retablir(db, sauvegarde)).toMatchObject({ retablies: 0, dejaRetablies: N });
    expect(db.ecritures).toHaveLength(n);
  });

  it("à blanc : compte, n'écrit rien", async () => {
    const { db, sauvegarde } = await apresPassage();
    const avant = etat(db);
    expect(await retablir(db, sauvegarde, { aBlanc: true })).toMatchObject({
      aRetablir: N,
      retablies: 0,
    });
    expect(etat(db)).toEqual(avant);
  });

  it("un texte retouché depuis : fiche sautée et comptée, les autres rétablies", async () => {
    const { db, sauvegarde } = await apresPassage();
    db.traductions.get(`img-${a}`).alt = "retouché après le passage";
    const fiche = structuredClone(db.traductions.get(`img-${a}`));
    expect(await retablir(db, sauvegarde)).toMatchObject({ retouchees: 1, retablies: N - 1 });
    expect(db.traductions.get(`img-${a}`)).toEqual(fiche);
    expect(db.traductions.get(`img-${b}`).alt).toBe("ancien alt");
  });

  it("une date qui a bougé depuis l'écriture est gardée, les textes sont rétablis", async () => {
    const { db, sauvegarde } = await apresPassage();
    const plusTard = new Date("2030-01-01");
    db.images.get(a).updatedAt = plusTard;
    db.traductions.get(`img-${b}`).updatedAt = plusTard;
    await retablir(db, sauvegarde);
    expect(db.images.get(a)).toMatchObject({
      keywordsPrimary: "ancien mot-clé",
      updatedAt: plusTard,
    });
    expect(db.traductions.get(`img-${b}`)).toMatchObject({
      alt: "ancien alt",
      updatedAt: plusTard,
    });
    expect(db.images.get(b).updatedAt).toEqual(new Date("2020-01-01"));
  });

  it("depuis l'artefact (--sauvegarde-seule) : textes rétablis, date actuelle gardée", async () => {
    const db = fausseBase();
    const artefact = sauvegardeNeuve();
    await maj(db, LOTS, { sauvegarde: artefact, sauvegardeSeule: true });
    await maj(db);
    const date = db.images.get(a).updatedAt;
    expect(await retablir(db, artefact)).toMatchObject({ retablies: N });
    expect(db.traductions.get(`img-${a}`).title).toBe("ancien title");
    expect(db.images.get(a).updatedAt).toEqual(date);
  });

  it.each([
    ["l'image", (db: any) => db.images.get(a)],
    ["la traduction", (db: any) => db.traductions.get(`img-${a}`)],
  ])("verrou : %s modifiée pendant le retour arrière annule tout", async (_nom, ligne) => {
    const { db, sauvegarde } = await apresPassage();
    const transaction = db.$transaction;
    let attendu: unknown;
    db.$transaction = async (corps: any) => {
      ligne(db).updatedAt = new Date("2030-01-01");
      attendu = etat(db);
      return transaction(corps);
    };
    expect(await retablir(db, sauvegarde)).toMatchObject({ retablies: 0, erreurs: 1 });
    expect(etat(db)).toEqual(attendu);
  });

  it("un JSON vide est remis avec la valeur Prisma prévue, jamais un null nu", async () => {
    const { db, sauvegarde } = await apresPassage();
    const s = JSON.parse(readFileSync(sauvegarde, "utf8"));
    s.fiches = s.fiches.slice(0, 1);
    s.fiches[0].avant.traduction.faq = null;
    writeFileSync(sauvegarde, JSON.stringify(s));
    const n = db.ecritures.length;
    const vues: any[] = [];
    const ecrire = db.imageAssetTranslation.updateMany;
    db.imageAssetTranslation.updateMany = async (q: any) => (vues.push(q.data.faq), ecrire(q));
    await retablir(db, sauvegarde, { nullJson: "DbNull" });
    expect(vues).toEqual(["DbNull"]);
    // La fausse base garde « DbNull » tel quel : la relecture le refuse et tout est annulé.
    expect(db.ecritures).toHaveLength(n);
  });

  it("une sauvegarde qui touche un autre champ est refusée", async () => {
    const { db, sauvegarde } = await apresPassage();
    const s = JSON.parse(readFileSync(sauvegarde, "utf8"));
    s.fiches[0].avant.traduction.isPublished = false;
    s.fiches[0].apres.traduction.isPublished = true;
    writeFileSync(sauvegarde, JSON.stringify(s));
    const avant = etat(db);
    await expect(retablir(db, sauvegarde)).rejects.toThrow(REFUS);
    expect(etat(db)).toEqual(avant);
  });

  it("--retablir= : lu, exige un fichier et la portée maj-textes-lots", async () => {
    expect(seed.lireRetablir([])).toBeNull();
    expect(seed.lireRetablir(["--retablir=/tmp/x.json"])).toBe("/tmp/x.json");
    expect(() => seed.lireRetablir(["--retablir="])).toThrow(/exige un fichier/);
    const { db, avant, sauvegarde } = await apresPassage();
    await expect(seed.seed(db, "nouvelles-seulement", { retablir: sauvegarde })).rejects.toThrow(
      /--retablir/,
    );
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    await seed.seed(db, "maj-textes-lots", { retablir: sauvegarde });
    expect(etat(db)).toEqual(avant);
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

  it("fiche retouchée à la main : sortie 0, à l'aller comme au retour arrière", async () => {
    const db = fausseBase();
    const sauvegarde = sauvegardeNeuve();
    db.traductions.get(`img-${LOTS[0]!.slug}`).faq = null;
    expect(await sortie(db, { SEED_SAUVEGARDE: sauvegarde })).toEqual([]);
    db.traductions.get(`img-${LOTS[1]!.slug}`).alt = "retouché après le passage";
    const exit = vi.mocked(process.exit);
    await seed.seed(db, "maj-textes-lots", { retablir: sauvegarde });
    expect(exit).not.toHaveBeenCalled();
    expect(db.traductions.get(`img-${LOTS[2]!.slug}`).alt).toBe("ancien alt");
  });

  it("retour arrière sans aucune fiche en base : sortie 1", async () => {
    const sauvegarde = sauvegardeNeuve();
    await sortie(fausseBase(), { SEED_SAUVEGARDE: sauvegarde });
    const vide = fausseBase({ sansImage: LOTS.map((e) => e.slug) });
    await seed.seed(vide, "maj-textes-lots", { retablir: sauvegarde });
    expect(vi.mocked(process.exit)).toHaveBeenCalledWith(1);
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
