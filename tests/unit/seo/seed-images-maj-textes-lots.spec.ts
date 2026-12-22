/* eslint-disable @typescript-eslint/no-explicit-any -- faux client Prisma */
// @vitest-environment node
//
// Portée « maj-textes-lots » du semis : met à jour les SEULS textes des fiches des 4 lots
// déjà en base. Une ancienne image n'est jamais touchée, rien n'est créé, un second passage
// n'écrit rien, le mode à blanc n'écrit rien.

import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

const seed = createRequire(import.meta.url)(join(process.cwd(), "scripts", "seed-images.cjs")) as {
  seed: (db: unknown, portee?: string, opts?: { aBlanc?: boolean }) => Promise<void>;
  majTextesLots: (
    db: unknown,
    fiches: Entree[],
    opts?: { aBlanc?: boolean; journal?: { log: () => void; error: () => void } },
  ) => Promise<{
    total: number;
    absentes: number;
    aModifier: number;
    modifiees: number;
    inchangees: number;
    restantes: number;
    erreurs: number;
  }>;
  lireFichesDesLots: () => Entree[];
  lirePortee: (env?: Record<string, string>, argv?: string[]) => string;
  lireABlanc: (env?: Record<string, string>, argv?: string[]) => boolean;
};

type Entree = { slug: string; module: string; fiche: Record<string, any> };
const MUET = { log: () => undefined, error: () => undefined };
const LOTS = seed.lireFichesDesLots();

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
function fausseBase(options: { sansTraduction?: string[]; sansImage?: string[] } = {}) {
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
      isActive: true,
      width: e.fiche.width ?? 1,
      filePath: `images/${e.slug}.webp`,
    });
    if (options.sansTraduction?.includes(e.slug)) continue;
    traductions.set(id, {
      id: `tr-${e.slug}`,
      imageId: id,
      languageCode: "fr",
      isPublished: false, // dépubliée volontairement : ne doit jamais être remise à true
      slug: e.slug,
      ...Object.fromEntries(CHAMPS_TRADUCTION.map((c) => [c, `ancien ${c}`])),
    });
  }
  images.set("axion-ia-ancienne-image", {
    id: "img-ancienne",
    slug: "axion-ia-ancienne-image",
    keywordsPrimary: "intact",
    keywordsSecondary: null,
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
  const db = {
    ecritures,
    creations,
    images,
    traductions,
    imageAsset: {
      findUnique: async ({ where, select }: any) => {
        const l = images.get(where.slug);
        return l ? lire(l, select) : null;
      },
      update: async ({ where, data }: any) => {
        const l = [...images.values()].find((i) => i.id === where.id);
        ecritures.push({ table: "imageAsset", id: where.id, data });
        Object.assign(l, data);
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
        ecritures.push({ table: "translation", id: where.id, data });
        Object.assign(l, data);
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
    const bilan = await seed.majTextesLots(db, LOTS, { journal: MUET });
    expect(bilan).toMatchObject({
      total: 68,
      aModifier: 68,
      modifiees: 68,
      restantes: 0,
      erreurs: 0,
    });
    const permis = new Set([...CHAMPS_TRADUCTION, "keywordsPrimary", "keywordsSecondary"]);
    for (const w of db.ecritures) {
      expect(Object.keys(w.data).filter((k) => !permis.has(k))).toEqual([]);
    }
    // Les champs hors texte sont intacts.
    for (const t of db.traductions.values()) {
      if (t.imageId !== "img-ancienne") expect(t.isPublished).toBe(false);
    }
    for (const i of db.images.values()) {
      if (i.id !== "img-ancienne") {
        expect(i.isActive).toBe(true);
        expect(i.filePath).toBe(`images/${i.slug}.webp`);
      }
    }
    // Une ancienne image n'est ni lue en écriture ni modifiée.
    expect(db.ecritures.filter((w) => /ancienne/.test(String(w.id)))).toEqual([]);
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
    await seed.majTextesLots(db, LOTS, { journal: MUET });
    const avant = db.ecritures.length;
    const bilan = await seed.majTextesLots(db, LOTS, { journal: MUET });
    expect(db.ecritures.length).toBe(avant);
    expect(bilan).toMatchObject({ aModifier: 0, modifiees: 0, inchangees: 68, erreurs: 0 });
  });

  it("à blanc : compte les fiches à modifier mais n'écrit rien", async () => {
    const db = fausseBase();
    const bilan = await seed.majTextesLots(db, LOTS, { aBlanc: true, journal: MUET });
    expect(db.ecritures).toEqual([]);
    expect(bilan).toMatchObject({ aModifier: 68, modifiees: 0 });
  });

  it("ne réécrit qu'une fiche changée, et que ses champs changés (ordre des clés de la FAQ ignoré)", async () => {
    const db = fausseBase();
    await seed.majTextesLots(db, LOTS, { journal: MUET });
    const avant = db.ecritures.length;
    const slug = LOTS[0]!.slug;
    const tr = db.traductions.get(`img-${slug}`);
    tr.alt = "texte modifié à la main en base";
    // jsonb ne garde pas l'ordre des clés : ce n'est pas un écart.
    tr.faq = tr.faq.map((q: any) => ({ reponse: q.reponse, question: q.question }));
    const bilan = await seed.majTextesLots(db, LOTS, { journal: MUET });
    expect(bilan.modifiees).toBe(1);
    const ecrit = db.ecritures.slice(avant);
    expect(ecrit).toHaveLength(1);
    expect(Object.keys(ecrit[0]!.data)).toEqual(["alt"]);
  });

  it("ne crée rien : image ou traduction fr absente = ignorée", async () => {
    const [a, b] = [LOTS[0]!.slug, LOTS[1]!.slug];
    const db = fausseBase({ sansImage: [a], sansTraduction: [b] });
    const bilan = await seed.majTextesLots(db, LOTS, { journal: MUET });
    expect(db.creations).toEqual([]);
    expect(bilan.absentes).toBe(2);
    expect(bilan.modifiees).toBe(66);
  });

  it("seed(…, « maj-textes-lots ») n'utilise ni upsert ni création, et ne lit pas les anciennes images", async () => {
    const db = fausseBase();
    const muet = vi.spyOn(console, "log").mockImplementation(() => undefined);
    try {
      await seed.seed(db, "maj-textes-lots", { aBlanc: false });
    } finally {
      muet.mockRestore();
    }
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
