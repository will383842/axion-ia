/* eslint-disable @typescript-eslint/no-explicit-any -- faux client Prisma */
// @vitest-environment node
//
// Anciennes fiches de la banque d'images (hors 4 lots) : leurs textes passent par la portée
// « maj-textes-lots », avec toutes ses protections, et JAMAIS par la création.

import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { IMAGES_MASQUEES } from "@/content/galerie/images-masquees";
import { TEXTES_PHOTOS_FONDATEUR } from "@/content/galerie/textes-photos-fondateur";
import { cleanImageTitle } from "@/server/image-bank/utils/title";

const RACINE = process.cwd();
const require_ = createRequire(import.meta.url);
type Fiche = Record<string, any>;
type Entree = { slug: string; slugPublic: string; module: string; fiche: Fiche };
type Semis = {
  LOTS_SUPPLEMENTAIRES: Array<{ dossier: string; nom: string; facultatif?: boolean }>;
  seed: (db: unknown, portee: string, options?: { aBlanc?: boolean }) => Promise<void>;
  lireLotAnciennes: () => { nom: string; fiches: Entree[] | null };
  lireLotsDesLots: () => Array<{ nom: string; fiches: Entree[] | null }>;
  lireToutesLesFiches: () => Entree[];
  lireAnciensTextes: () => Record<string, Record<string, string[]>>;
  defautsDesLots: (fiches: Entree[], lots?: unknown) => string[];
  empreinteTexte: (valeur: unknown) => string;
  CHAMPS_TEXTE: string[];
  majTextesLots: (
    db: unknown,
    fiches: Entree[],
    options: Record<string, unknown>,
  ) => Promise<Record<string, number>>;
};
const seed = require_(join(RACINE, "scripts", "seed-images.cjs")) as Semis;
const { construire } = require_(join(RACINE, "scripts", "image-bank", "anciennes-fiches.cjs")) as {
  construire: () => Entree[];
};

const FICHES = seed.lireLotAnciennes().fiches!;
const FONDATEUR = FICHES.filter((f) => f.slug.includes("williams-jullin"));
const parSlug = (slug: string) => FICHES.find((f) => f.slugPublic === slug)!;
const MUET = { log: () => undefined, error: () => undefined };
const DOSSIER = mkdtempSync(join(tmpdir(), "anciennes-"));

describe("anciennes fiches : le fichier embarqué", () => {
  it("est à jour avec fiches-validees.json", () => {
    expect(FICHES, "lancer : node scripts/image-bank/anciennes-fiches.cjs").toEqual(construire());
    // 208 : 188 fiches visibles avant le 23/12, plus les 18 villes et les 2 bannières remises
    // en ligne ; 207 depuis que la copie de « bénéfices premier jour » est cachée elle aussi.
    // 206 : une photo du fondateur retirée le 26/12 sur son ordre.
    expect(FICHES).toHaveLength(206);
  });

  it("exclut les images cachées", () => {
    const masquees = new Set(IMAGES_MASQUEES.map((i) => i.slug));
    const fautes = FICHES.filter((f) => masquees.has(f.slug) || masquees.has(f.slugPublic));
    expect(fautes).toEqual([]);
  });

  it("porte les 13 fiches du fondateur, les mêmes que l'affichage", () => {
    expect(FONDATEUR.map((f) => f.slug).sort()).toEqual(
      Object.keys(TEXTES_PHOTOS_FONDATEUR).sort(),
    );
  });

  it("porte le slug de l'image (la clé en base), fichier à l'appui", () => {
    // Portraits du fondateur : seule leur vignette est dans le dépôt.
    const sans = FICHES.filter((f) =>
      [`${f.slug}.webp`, `${f.slug}-thumb.webp`].every(
        (n) => !existsSync(join(RACINE, "public/images", n)),
      ),
    );
    expect(sans.map((f) => f.slug)).toEqual([]);
    expect(FICHES.filter((f) => f.slug !== f.slugPublic)).toHaveLength(4);
  });

  it("part dans l'image Docker avec private/, sans copie à ajouter au workflow", () => {
    expect(readFileSync(join(RACINE, "Dockerfile"), "utf8")).toMatch(
      /^COPY --from=builder .*\/app\/private \.\/private$/m,
    );
    expect(readFileSync(join(RACINE, ".dockerignore"), "utf8")).not.toMatch(/^private/m);
  });

  it("n'ajoute rien à la création : seules les 7 mises en scène du fondateur y étaient déjà", () => {
    const crees = new Set(seed.lireToutesLesFiches().map((f) => f.slug));
    const communes = FICHES.filter((f) => crees.has(f.slug) || crees.has(f.slugPublic));
    expect(communes).toHaveLength(7);
    expect(communes.filter((f) => !FONDATEUR.includes(f))).toEqual([]);
  });
});

describe("anciennes fiches : les textes", () => {
  it("aucun défaut de forme", () => {
    expect(seed.defautsDesLots(FICHES)).toEqual([]);
  });

  it("le nom est toujours « Axion-IA.com »", () => {
    const fautes = FICHES.filter((f) => /Axion[- ]IA(?!\.com)/.test(JSON.stringify(f.fiche)));
    expect(fautes.map((f) => f.slug)).toEqual([]);
  });

  it("titres entiers (60 signes au plus), alt de 30 à 125, description méta de 140 à 160", () => {
    const fautes: string[] = [];
    for (const { slug, fiche } of FICHES) {
      for (const c of ["title", "metaTitle"]) {
        if (cleanImageTitle(fiche[c]) !== fiche[c]) fautes.push(`${slug} : ${c}`);
      }
      const [alt, meta] = [fiche.alt.length, fiche.metaDescription.length];
      if (alt < 30 || alt > 125) fautes.push(`${slug} : alt ${alt}`);
      if (meta < 140 || meta > 160) fautes.push(`${slug} : metaDescription ${meta}`);
    }
    expect(fautes).toEqual([]);
  });

  it("fondateur : il est nommé, sans offre, appel ni promesse, et chaque titre est distinct", () => {
    const vente =
      /accompagnement|coaching|audit IA|sur mesure|contact|écrivez|racontez|envoyez|vos |votre |gagne|garanti|devis/i;
    const fautes = FONDATEUR.filter(
      (f) => vente.test(JSON.stringify(f.fiche)) || !f.fiche.alt.includes("Williams Jullin"),
    );
    expect(fautes.map((f) => f.slug)).toEqual([]);
    for (const c of ["title", "metaTitle", "ogTitle", "embedTitle", "keywordsPrimary"]) {
      expect(new Set(FONDATEUR.map((f) => f.fiche[c])).size, c).toBe(FONDATEUR.length);
    }
  });

  it("fondateur : chaque scène mise en scène se dit illustration, exemple ou décor", () => {
    // L'expression « mise en situation » est exclue des fiches : on le dit autrement.
    const scenes = FONDATEUR.filter((f) => f.slug.startsWith("axion-ia-"));
    expect(scenes).toHaveLength(7);
    const muettes = scenes.filter(
      ({ fiche }) =>
        !/illustr|décor/i.test(`${fiche.description} ${fiche.aiSummary}`) ||
        /pendant une|en pleine|lors d/i.test(String(fiche.caption)),
    );
    expect(muettes.map((f) => f.slug)).toEqual([]);
  });

  it("aucune formule d'appel dans plus de 3 descriptions", () => {
    const formules = new Map<string, number>();
    for (const { fiche } of FICHES) {
      for (const p of new Set<string>(fiche.description.split(/(?<=[.?!])\s+/))) {
        if (/écrivez-nous|contactez-nous|parlons-en|envoyez-nous|dites-nous/i.test(p)) {
          formules.set(p, (formules.get(p) ?? 0) + 1);
        }
      }
    }
    expect([...formules].filter(([, n]) => n > 3)).toEqual([]);
  });
});

describe("anciennes fiches : écriture par « maj-textes-lots »", () => {
  const FLEURISTE = "axion-ia-audit-ia-evaluation-maturite-digitale-entreprise-banniere";
  const ANCIEN_TITRE = "Fleuriste : l'IA à la taille de votre boutique";

  /** Une image et sa traduction, aux textes du dépôt sauf `change`. */
  function base(e: Entree, change: Fiche = {}, slugTraduction = e.slugPublic) {
    const date = new Date("2026-12-03");
    const { keywordsPrimary, keywordsSecondary, ...textes } = { ...e.fiche, ...change };
    const image: Fiche = {
      id: "i",
      slug: e.slug,
      updatedAt: date,
      keywordsPrimary,
      keywordsSecondary,
      isActive: true,
      deletedAt: null,
    };
    const traduction: Fiche = {
      id: 1,
      slug: slugTraduction,
      updatedAt: date,
      isPublished: true,
      ...textes,
    };
    const ecrire =
      (ligne: Fiche) =>
      async ({ data }: any) => {
        Object.assign(ligne, data);
        return { count: 1 };
      };
    const db: any = {
      image,
      traduction,
      imageAsset: {
        findUnique: async ({ where }: any) => (where.slug === e.slug ? { ...image } : null),
        updateMany: ecrire(image),
      },
      imageAssetTranslation: {
        findUnique: async () => ({ ...traduction }),
        updateMany: ecrire(traduction),
      },
    };
    db.$transaction = async (corps: (tx: unknown) => Promise<void>) => corps(db);
    return db;
  }
  const maj = (db: unknown, e: Entree) =>
    seed.majTextesLots(db, [e], { journal: MUET, sauvegarde: join(DOSSIER, "s.json") });

  it("anciens-textes.json connaît chaque texte actuel et ceux appliqués le 2026-12-03", () => {
    const anciens = seed.lireAnciensTextes();
    const manquants = FICHES.flatMap((e) =>
      seed.CHAMPS_TEXTE.filter(
        (c) => !anciens[e.slug]?.[c]?.includes(seed.empreinteTexte(e.fiche[c])),
      ).map((c) => `${e.slug} · ${c}`),
    );
    expect(manquants, "lancer : node scripts/image-bank/anciens-textes.cjs").toEqual([]);
    expect(anciens[FLEURISTE]!.title).toContain(seed.empreinteTexte(ANCIEN_TITRE));
    // Texte posé par la migration 20261205130000, jamais par un fichier de fiches.
    expect(
      anciens["axion-ia-citation-intelligence-artificielle-valeur-impact-editorial"]!.title,
    ).toContain(seed.empreinteTexte("Citation IA en entreprise : la valeur, c’est l’impact"));
  });

  it("remplace l'ancien texte du dépôt ; un 2e passage n'écrit rien", async () => {
    const e = parSlug(FLEURISTE);
    const db = base(e, { title: ANCIEN_TITRE });
    expect(await maj(db, e)).toMatchObject({ aModifier: 1, modifiees: 1, erreurs: 0 });
    expect(db.traduction.title).toBe(e.fiche.title);
    expect(await maj(db, e)).toMatchObject({ modifiees: 0, inchangees: 1 });
  });

  it("n'écrase jamais un texte retouché à la main", async () => {
    const e = parSlug(FLEURISTE);
    const db = base(e, { title: "Titre corrigé dans la console" });
    expect(await maj(db, e)).toMatchObject({ retouchees: 1, modifiees: 0 });
    expect(db.traduction.title).toBe("Titre corrigé dans la console");
  });

  it.each(seed.CHAMPS_TEXTE)(
    "une retouche de « %s » fait sauter la fiche ENTIÈRE, même si un autre champ est connu",
    async (champ) => {
      const e = parSlug(FLEURISTE);
      const autre = champ === "title" ? "metaTitle" : "title";
      const retouche: Fiche = {
        [autre]: champ === "title" ? e.fiche.metaTitle : ANCIEN_TITRE,
        [champ]:
          champ === "faq"
            ? [{ question: "À la main ?", reponse: "Oui." }]
            : champ === "keywordsSecondary"
              ? ["à la main"]
              : "Texte corrigé dans la console",
      };
      const db = base(e, retouche);
      const avant = structuredClone([db.image, db.traduction]);
      expect(await maj(db, e)).toMatchObject({ retouchees: 1, aModifier: 0, modifiees: 0 });
      expect([db.image, db.traduction]).toEqual(avant);
    },
  );

  it("les 6 portraits du fondateur sont sautés tant que l'empreinte de leur texte manque", async () => {
    // Leurs textes en base n'ont jamais été dans une fiche du dépôt : on prend ici ceux que le
    // site affiche. Enregistrer leurs empreintes sans avoir lu la base ouvrirait l'écrasement.
    const portraits = FONDATEUR.filter((f) => !f.slug.startsWith("axion-ia-"));
    expect(portraits).toHaveLength(6);
    for (const e of portraits) {
      const { title, alt, caption, description } = TEXTES_PHOTOS_FONDATEUR[e.slug]!;
      const enBase = { title, alt, caption, description };
      expect(Object.values(enBase).filter((v) => !v)).toEqual([]);
      const db = base(e, enBase);
      const avant = structuredClone([db.image, db.traduction]);
      expect(await maj(db, e), e.slug).toMatchObject({ retouchees: 1, modifiees: 0 });
      expect([db.image, db.traduction]).toEqual(avant);

      // Empreintes lues puis ajoutées : la fiche part. C'est donc bien leur absence qui la retient.
      const anciens = structuredClone(seed.lireAnciensTextes());
      for (const [champ, v] of Object.entries(enBase)) {
        anciens[e.slug]![champ]!.push(seed.empreinteTexte(v));
      }
      const options = { journal: MUET, sauvegarde: join(DOSSIER, "s.json"), anciens };
      expect(await seed.majTextesLots(db, [e], options), e.slug).toMatchObject({ modifiees: 1 });
    }
  });

  it("saute une image cachée sous son slug public, même si le slug de l'image diffère", async () => {
    const e = parSlug(FLEURISTE);
    const db = base(e, { title: ANCIEN_TITRE }, IMAGES_MASQUEES[0]!.slug);
    expect(await maj(db, e)).toMatchObject({ cachees: 1, modifiees: 0 });
    expect(db.traduction.title).toBe(ANCIEN_TITRE);
  });
});

describe("anciennes fiches et lots : ce qui manque dans le conteneur", () => {
  const LOTS = seed.LOTS_SUPPLEMENTAIRES;
  const OBLIGATOIRES = LOTS.filter((l) => !l.facultatif);
  const FACULTATIF = LOTS.find((l) => l.facultatif)!;
  const depot = (dossier: string) => join(RACINE, "docs/image-bank", dossier, "fiches.json");
  const dossiers: string[] = [];
  afterEach(() => {
    vi.restoreAllMocks();
    for (const d of dossiers.splice(0)) rmSync(d, { recursive: true, force: true });
  });

  /** Le script et ses fichiers posés comme par le workflow, sans docs/ ni src/ à côté. */
  function conteneur({ sans = [] as string[], facultatif = false } = {}) {
    const racine = mkdtempSync(join(tmpdir(), "conteneur-"));
    dossiers.push(racine);
    const poser = (source: string, cible: string) => {
      mkdirSync(dirname(join(racine, cible)), { recursive: true });
      copyFileSync(source, join(racine, cible));
    };
    poser(join(RACINE, "scripts/seed-images.cjs"), "scripts/seed-images.cjs");
    poser(join(RACINE, "src/content/galerie/images-masquees.ts"), "scripts/images-masquees.ts");
    poser(join(RACINE, "docs/image-bank/anciens-textes.json"), "scripts/anciens-textes.json");
    for (const l of OBLIGATOIRES) {
      if (!sans.includes(l.dossier)) poser(depot(l.dossier), `scripts/${l.nom}`);
    }
    if (!sans.includes("anciennes-fiches")) {
      const f = "private/image-bank/anciennes-fiches.json";
      poser(join(RACINE, f), f);
    }
    if (facultatif) {
      const fiche = { ...FICHES[0]!, slug: "axion-ia-fiche-du-lot-facultatif" };
      writeFileSync(join(racine, "scripts", FACULTATIF.nom), JSON.stringify([fiche]));
    }
    return require_(join(racine, "scripts/seed-images.cjs")) as Semis;
  }

  /** Lance la portée à blanc : slugs demandés à la base, erreurs affichées, code de sortie. */
  async function passer(s: Semis) {
    const lus: string[] = [];
    const erreurs: string[] = [];
    const sorties: unknown[] = [];
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation((m) => void erreurs.push(String(m)));
    vi.spyOn(process, "exit").mockImplementation(((c: unknown) => sorties.push(c)) as never);
    const findUnique = async ({ where }: any) => {
      lus.push(where.slug);
      return null;
    };
    await s.seed({ imageAsset: { findUnique } }, "maj-textes-lots", { aBlanc: true });
    return { lus, erreurs: erreurs.join("\n"), sorties };
  }

  it("6 lots déclarés, puis les anciennes fiches ; seul le facultatif absent n'est pas rendu", () => {
    const noms = [
      "banque-2026-12",
      "banque-transfo-2026-12",
      "banque-archi-2026-12",
      "banque-services-2026-12",
      "banque-2027-01",
      "banque-cas-logos-2026-12",
    ];
    const rendus = (s: Semis) => s.lireLotsDesLots().map((l) => l.nom);
    expect(LOTS.map((l) => l.dossier)).toEqual(noms);
    expect(FACULTATIF.dossier).toBe("banque-cas-logos-2026-12");
    expect(rendus(conteneur({ facultatif: true }))).toEqual([...noms, "anciennes-fiches"]);
    expect(rendus(conteneur())).toEqual([...noms.slice(0, 5), "anciennes-fiches"]);
    // Le dépôt lui-même, avant comme après la fusion de #4506.
    const present = existsSync(depot(FACULTATIF.dossier));
    expect(rendus(seed)).toEqual([...(present ? noms : noms.slice(0, 5)), "anciennes-fiches"]);
  });

  it.each([false, true])(
    "lot facultatif présent = %s : le passage lit tout",
    async (facultatif) => {
      const { lus, erreurs } = await passer(conteneur({ facultatif }));
      expect(erreurs).not.toContain("REFUS");
      expect(lus).toHaveLength(80 + FICHES.length + (facultatif ? 1 : 0));
      expect(lus.includes("axion-ia-fiche-du-lot-facultatif")).toBe(facultatif);
    },
  );

  it.each(["anciennes-fiches", ...OBLIGATOIRES.map((l) => l.dossier)])(
    "« %s » absent : refus de TOUT, rien n'est lu en base, sortie 1",
    async (nom) => {
      const { lus, erreurs, sorties } = await passer(conteneur({ sans: [nom], facultatif: true }));
      expect(erreurs).toContain(`lot « ${nom} » absent`);
      expect(lus).toEqual([]);
      expect(sorties).toContain(1);
    },
  );
});

describe("anciens-textes : aucune empreinte perdue", () => {
  const FICHIER = "docs/image-bank/anciens-textes.json";
  const paires = (o: Record<string, Record<string, string[]>>) =>
    Object.entries(o).flatMap(([slug, champs]) =>
      Object.entries(champs).flatMap(([c, es]) => es.map((e) => `${slug} · ${c} · ${e}`)),
    );

  it("au moins 286 fiches et 5 404 empreintes, toutes distinctes", () => {
    // Plancher et non compte exact : la liste ne fait que grandir, à chaque texte changé.
    // Une empreinte perdue ferait passer un ancien texte du dépôt pour une retouche.
    const anciens = JSON.parse(readFileSync(join(RACINE, FICHIER), "utf8"));
    expect(Object.keys(anciens).length).toBeGreaterThanOrEqual(286);
    // 5 432 moins les 28 empreintes « FAQ vide », retirées exprès (IMAGES-65, défaut 2).
    expect(paires(anciens).length).toBeGreaterThanOrEqual(5404);
    expect(new Set(paires(anciens)).size).toBe(paires(anciens).length);
  });

  /** Relance le vrai script sur une copie des fichiers qu'il lit. */
  function relancer(sans?: string, preparer?: (racine: string) => void) {
    const racine = mkdtempSync(join(tmpdir(), "anciens-textes-"));
    try {
      const fichiers = [
        FICHIER,
        "scripts/seed-images.cjs",
        "scripts/image-bank/anciens-textes.cjs",
        "private/image-bank/anciennes-fiches.json",
        "docs/image-bank/propositions-essai/fiches-validees.json",
        "docs/image-bank/williams/fiches.json",
        "docs/image-bank/williams/portraits.json",
        ...seed.LOTS_SUPPLEMENTAIRES.map((l) => `docs/image-bank/${l.dossier}/fiches.json`),
      ];
      for (const f of fichiers) {
        if (f === sans || !existsSync(join(RACINE, f))) continue;
        mkdirSync(dirname(join(racine, f)), { recursive: true });
        copyFileSync(join(RACINE, f), join(racine, f));
      }
      preparer?.(racine);
      execFileSync(process.execPath, [join(racine, "scripts/image-bank/anciens-textes.cjs")], {
        stdio: "pipe",
      });
      return JSON.parse(readFileSync(join(racine, FICHIER), "utf8"));
    } finally {
      rmSync(racine, { recursive: true, force: true });
    }
  }

  it("relancer le script ne retire ni n'ajoute rien, lot facultatif absent ou non", () => {
    const avant = paires(seed.lireAnciensTextes()).sort();
    expect(paires(relancer()).sort()).toEqual(avant);
    const facultatif = seed.LOTS_SUPPLEMENTAIRES.find((l) => l.facultatif)!;
    const sans = relancer(`docs/image-bank/${facultatif.dossier}/fiches.json`);
    expect(paires(sans).sort()).toEqual(avant);
  });

  it.each([
    ["absent", undefined],
    ["null", null],
    ["liste vide", []],
    ["texte vide", ""],
  ])("un champ %s n'est pas enregistré comme ancien texte", (_nom, valeur) => {
    const avant = paires(seed.lireAnciensTextes()).sort();
    const apres = relancer(undefined, (racine) => {
      const f = join(racine, "docs/image-bank/banque-2026-12/fiches.json");
      const fiches = JSON.parse(readFileSync(f, "utf8")) as Entree[];
      for (const e of fiches) e.fiche.faq = valeur;
      writeFileSync(f, JSON.stringify(fiches));
    });
    expect(paires(apres).sort()).toEqual(avant);
  });

  it("une source obligatoire absente fait échouer le script au lieu d'être ignorée", () => {
    expect(() => relancer("docs/image-bank/banque-2026-12/fiches.json")).toThrow(/ENOENT/);
    expect(() => relancer("docs/image-bank/williams/portraits.json")).toThrow(/ENOENT/);
  });
});
