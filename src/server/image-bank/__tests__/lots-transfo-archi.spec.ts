/* eslint-disable @typescript-eslint/no-explicit-any -- faux client Prisma */
// @vitest-environment node
//
// Lots « transformation » (24) et « architecte IA » (8) de la galerie : une page par image,
// chacune unique. Garde : fichiers présents, slugs, textes bornés, interdits, voix, unicité
// (aucune description ni FAQ trop semblable), crédit XMP sans marque C2PA, semis en création seule.

import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { liensDeFiche } from "../services/image-liens.service";
import { fragments, jaccard } from "../reecriture/unicite";
import {
  comparable,
  controlerLot,
  FICHIERS_EXISTANTS,
  lire,
  motsDeLaPage,
  type EntreeLot,
} from "./controle-lot-galerie";

const RACINE = process.cwd();
const TRANSFO = lire("docs/image-bank/banque-transfo-2026-12/fiches.json");
const ARCHI = lire("docs/image-bank/banque-archi-2026-12/fiches.json");
const LOT = [...TRANSFO, ...ARCHI];
const EXISTANTES = FICHIERS_EXISTANTS.flatMap(lire);
const FAMILLES = [
  "charges-couts",
  "marge-rentabilite",
  "chiffre-affaires-ventes",
  "productivite",
  "transformation",
  "architecture-ia",
];

const seed = createRequire(import.meta.url)(join(RACINE, "scripts", "seed-images.cjs")) as {
  semerFiches: (
    db: unknown,
    fiches: unknown[],
    journal?: { log: () => void; error: () => void },
  ) => Promise<{ crees: number; ignores: number; erreurs: number; attente: number }>;
};
const MUET = { log: () => undefined, error: () => undefined };

const f = (e: EntreeLot) => e.fiche as Record<string, any>;

describe("lots transformation et architecte IA : données", () => {
  it("24 + 8 fiches, slugs uniques « axion-ia-<message>-carre », jamais de préfixe williams-jullin", () => {
    expect(TRANSFO).toHaveLength(24);
    expect(ARCHI).toHaveLength(8);
    expect(new Set(LOT.map((e) => e.slug)).size).toBe(32);
    for (const e of LOT) {
      expect(e.slug, e.slug).toMatch(/^axion-ia-[a-z0-9]+(?:-[a-z0-9]+)*-carre$/);
      expect(e.slug).not.toMatch(/williams|jullin/);
      expect(e.slug).not.toMatch(/pourcent|euros?-|grenoble/);
    }
    for (const e of EXISTANTES) expect(LOT.some((n) => n.slug === e.slug)).toBe(false);
  });

  it("chaque fiche a sa source, ses trois fichiers publics et ses dimensions réelles", () => {
    for (const e of LOT) {
      expect(existsSync(join(RACINE, (e as any).source)), e.slug).toBe(true);
      for (const nom of [`${e.slug}.webp`, `${e.slug}.avif`, `${e.slug}-thumb.webp`]) {
        expect(existsSync(join(RACINE, "public", "images", nom)), nom).toBe(true);
      }
      expect([e.width, e.height]).toEqual([1080, 1080]);
      expect(e.module).toBe("proposition");
    }
  });

  it("chaque fiche est dans une famille déclarée ; les familles du lot sont complètes", () => {
    for (const e of LOT) expect(FAMILLES, e.slug).toContain((e as any).famille);
    expect(new Set(ARCHI.map((e) => (e as any).famille))).toEqual(new Set(["architecture-ia"]));
    expect(new Set(TRANSFO.map((e) => (e as any).famille)).size).toBe(5);
  });

  it("textes complets, bornés, sans interdit, avec « Axion-IA.com », 4 questions, liens autorisés", () => {
    const interdit =
      /!|\bréseaux\b|générée? par IA|garanti|freelance|gratuit|indépendant|mise en relation|Grenoble|€|\bprix\b|\d+ ?%|\bcabinet\b/i;
    for (const e of LOT) {
      const fi = f(e);
      for (const k of [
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
        "keywordsPrimary",
      ]) {
        expect(typeof fi[k] === "string" && fi[k].trim().length > 0, `${e.slug}.${k}`).toBe(true);
        expect(fi[k], `${e.slug}.${k}`).not.toMatch(interdit);
      }
      expect(fi.title.length, e.slug).toBeLessThanOrEqual(60);
      expect(fi.metaTitle.length, e.slug).toBeLessThanOrEqual(65);
      expect(fi.metaDescription.length, e.slug).toBeGreaterThanOrEqual(140);
      expect(fi.metaDescription.length, e.slug).toBeLessThanOrEqual(160);
      expect(fi.caption.length, e.slug).toBeLessThanOrEqual(500);
      expect(fi.faq, e.slug).toHaveLength(4);
      expect(JSON.stringify(fi), e.slug).not.toMatch(/Axion-IA(?!\.com)(?!\s*SAS)/);
      expect(JSON.stringify(fi), e.slug).not.toMatch(/Axion IA(?!\s*SAS)/);
      expect(`${fi.description} ${fi.aiSummary}`, e.slug).toContain("Axion-IA.com");
      expect(liensDeFiche(fi.liens, "fr").length, e.slug).toBe(fi.liens.length);
      expect(fi.liens, e.slug).toContain("/fr/contact");
      // Aucun chiffre sauf l'année 2027, repère porté par certains visuels.
      expect(JSON.stringify(fi).replace(/2027/g, ""), e.slug).not.toMatch(/\d/);
    }
  });

  it("vouvoiement, et la voix : jamais « Williams Jullin » seul, les deux formules alternent", () => {
    let equipes = 0;
    let collaborateurs = 0;
    for (const e of LOT) {
      const texte = JSON.stringify(f(e));
      expect(texte, e.slug).not.toMatch(/(?<![\p{L}])(?:tu|toi|tes)(?![\p{L}])/iu);
      for (const m of texte.matchAll(/Williams Jullin(.{0,25})/g)) {
        expect(m[1], `${e.slug} : ${m[0]}`).toMatch(/^ et ses (?:équipes|collaborateurs)/);
      }
      if (/Williams Jullin et ses équipes/.test(texte)) equipes++;
      if (/Williams Jullin et ses collaborateurs/.test(texte)) collaborateurs++;
    }
    expect(equipes).toBeGreaterThanOrEqual(10);
    expect(collaborateurs).toBeGreaterThanOrEqual(10);
  });
});

describe("lots transformation et architecte IA : une page unique chacune", () => {
  const rapports = controlerLot(LOT, EXISTANTES);

  it("chaque page passe les règles de la chaîne de réécriture et compte 300 mots au moins", () => {
    for (const r of rapports) {
      expect(r.manquements, r.slug).toEqual([]);
      expect(motsDeLaPage(LOT.find((e) => e.slug === r.slug)!), r.slug).toBeGreaterThanOrEqual(300);
    }
  });

  it("aucune page ne ressemble trop à une autre (titres, descriptions, FAQ, résumés, ouvertures)", () => {
    for (const r of rapports) expect(r.doublons, r.slug).toEqual([]);
  });

  it("le détecteur refuse bien deux descriptions ou deux FAQ trop semblables", () => {
    const a = LOT[0]!;
    const copie: EntreeLot = {
      ...a,
      slug: `${a.slug}-copie`,
      fiche: { ...a.fiche, title: `${a.fiche.title} bis` },
    };
    const r = controlerLot([copie], [a]);
    const champs = new Set(r[0]!.doublons.map((d) => d.champ));
    expect(champs.has("description")).toBe(true);
    expect(champs.has("faq")).toBe(true);
  });

  it("similarité maximale de description, de FAQ et de résumé sous 0,25 entre deux pages du lot", () => {
    const toutes = LOT.map(comparable);
    for (const champ of ["description", "faq", "aiSummary"] as const) {
      const texte = (c: (typeof toutes)[number]) =>
        champ === "faq" ? c.faq.map((q) => `${q.question} ${q.reponse}`).join(" ") : c[champ];
      for (let i = 0; i < toutes.length; i++) {
        for (let j = i + 1; j < toutes.length; j++) {
          const s = jaccard(fragments(texte(toutes[i]!)), fragments(texte(toutes[j]!)));
          expect(s, `${champ} ${toutes[i]!.slug} / ${toutes[j]!.slug}`).toBeLessThan(0.25);
        }
      }
    }
  });
});

describe("lots transformation et architecte IA : fichiers", () => {
  it("crédit et licence en XMP, aucune marque C2PA ni JUMBF dans les 96 fichiers", () => {
    for (const e of LOT) {
      for (const nom of [`${e.slug}.webp`, `${e.slug}-thumb.webp`, `${e.slug}.avif`]) {
        const octets = readFileSync(join(RACINE, "public", "images", nom)).toString("latin1");
        expect(octets, nom).not.toMatch(/c2pa|jumb|contentcredentials/i);
        if (nom.endsWith(".webp")) {
          expect(octets, nom).toContain("Axion IA SAS");
          expect(octets, nom).toContain(`/fr/galerie/${e.slug}`);
        }
      }
    }
  });
});

describe("lots transformation et architecte IA : semis en création seule", () => {
  function fauxClient() {
    const images: any[] = [];
    const traductions: any[] = [];
    let n = 0;
    return {
      images,
      traductions,
      imageAsset: {
        findUnique: async ({ where }: { where: any }) =>
          images.find((i) => i.slug === where.slug) ?? null,
        create: async ({ data }: { data: any }) => {
          const { translations, ...asset } = data;
          const ligne = { id: `img-${++n}`, ...asset };
          images.push(ligne);
          if (translations?.create) traductions.push({ imageId: ligne.id, ...translations.create });
          return ligne;
        },
      },
      imageAssetTranslation: {
        findUnique: async ({ where }: { where: any }) =>
          traductions.find(
            (t) =>
              t.imageId === where.imageId_languageCode.imageId &&
              t.languageCode === where.imageId_languageCode.languageCode,
          ) ?? null,
        create: async ({ data }: { data: any }) => {
          traductions.push(data);
          return data;
        },
      },
    };
  }

  it("crée les 32 pages avec FAQ et liens, puis un second passage ne modifie rien", async () => {
    const db = fauxClient();
    const bilan = await seed.semerFiches(db, LOT, MUET);
    expect(bilan).toEqual({ crees: 32, ignores: 0, erreurs: 0, attente: 0 });
    for (const e of LOT) {
      const img = db.images.find((i) => i.slug === e.slug)!;
      const tr = db.traductions.find((t) => t.imageId === img.id)!;
      expect(tr.metaTitle).toBe(f(e).metaTitle);
      expect(tr.faq).toHaveLength(4);
      expect(tr.liens).toEqual(f(e).liens);
      expect(tr.isPublished).toBe(true);
      expect(img.photographerName).toBeNull();
      expect(img.orientation).toBe("square");
    }
    const avant = JSON.stringify([db.images, db.traductions]);
    expect(await seed.semerFiches(db, LOT, MUET)).toEqual({
      crees: 0,
      ignores: 32,
      erreurs: 0,
      attente: 0,
    });
    expect(JSON.stringify([db.images, db.traductions])).toBe(avant);
  });
});
