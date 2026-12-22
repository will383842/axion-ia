/* eslint-disable @typescript-eslint/no-explicit-any -- faux client Prisma */
// @vitest-environment node
//
// Anciennes fiches de la banque d'images (hors 4 lots) : leurs textes passent par la portée
// « maj-textes-lots », avec toutes ses protections, et JAMAIS par la création.

import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { IMAGES_MASQUEES } from "@/content/galerie/images-masquees";
import { TEXTES_PHOTOS_FONDATEUR } from "@/content/galerie/textes-photos-fondateur";
import { cleanImageTitle } from "@/server/image-bank/utils/title";

const RACINE = process.cwd();
const require_ = createRequire(import.meta.url);
type Fiche = Record<string, any>;
type Entree = { slug: string; slugPublic: string; module: string; fiche: Fiche };
const seed = require_(join(RACINE, "scripts", "seed-images.cjs")) as {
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
    expect(FICHES).toHaveLength(210);
  });

  it("exclut les images cachées", () => {
    const masquees = new Set(IMAGES_MASQUEES.map((i) => i.slug));
    const fautes = FICHES.filter((f) => masquees.has(f.slug) || masquees.has(f.slugPublic));
    expect(fautes).toEqual([]);
  });

  it("porte les 14 fiches du fondateur, les mêmes que l'affichage", () => {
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
    expect(FICHES.filter((f) => f.slug !== f.slugPublic)).toHaveLength(8);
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

  it("est un lot de la portée, à côté des 4 autres", () => {
    expect(seed.lireLotsDesLots().map((l) => l.nom)).toEqual([
      "banque-2026-12",
      "banque-transfo-2026-12",
      "banque-archi-2026-12",
      "banque-services-2026-12",
      "anciennes-fiches",
    ]);
  });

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

  it("saute une image cachée sous son slug public, même si le slug de l'image diffère", async () => {
    const e = parSlug(FLEURISTE);
    const db = base(e, { title: ANCIEN_TITRE }, IMAGES_MASQUEES[0]!.slug);
    expect(await maj(db, e)).toMatchObject({ cachees: 1, modifiees: 0 });
    expect(db.traduction.title).toBe(ANCIEN_TITRE);
  });
});
