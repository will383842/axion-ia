/* eslint-disable @typescript-eslint/no-explicit-any -- faux client Prisma */
// @vitest-environment node
//
// Lot « transformation » (24 visuels carrés, 2026-12) : fiches ajoutées par la voie « lot fiches »
// du semeur (création seule, aucun appel payant). Données : docs/image-bank/banque-transfo-2026-12/.

import { createRequire } from "node:module";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { THEMES, THEME_DES_IMAGES, VITRINES } from "@/content/galerie/classement";
import { lireFaqFiche } from "../services/image-faq.service";
import { liensDeFiche } from "../services/image-liens.service";

const RACINE = process.cwd();
const DOSSIER = join(RACINE, "docs", "image-bank", "banque-transfo-2026-12");
const require = createRequire(import.meta.url);
const seed = require(join(RACINE, "scripts", "seed-images.cjs")) as {
  semerFiches: (
    db: unknown,
    fiches: unknown[],
    journal?: { log: () => void; error: () => void },
  ) => Promise<{ crees: number; ignores: number; erreurs: number; attente: number }>;
  lireFichesTransfo: () => Fiche[];
};
const regles = require(join(RACINE, "scripts", "regles-fiche-images.cjs")) as {
  controlerFiche: (fiche: Record<string, unknown>, contexte: { slug: string }) => string | null;
  JARGON: RegExp;
  INTERDITS_ROBOT: RegExp;
  FORBIDDEN_CLAIMS_HORS_GRENOBLE: RegExp;
};

type Fiche = {
  slug: string;
  module: string;
  width: number;
  height: number;
  texteImage: string;
  fiche: Record<string, any>;
};
const FICHES = JSON.parse(readFileSync(join(DOSSIER, "fiches.json"), "utf8")) as Fiche[];
const TRANSCRIPTIONS = JSON.parse(
  readFileSync(join(RACINE, "docs", "image-bank", "transcriptions.json"), "utf8"),
) as { slug: string; texte: string }[];
const MUET = { log: () => undefined, error: () => undefined };

const INTERDIT =
  /!|réseau|générée? par IA|garanti|freelance|gratuit|indépendant|mise en relation|Grenoble|sans discussion|\d|€|\bprix\b|\btarifs?\b/i;
const mots = (t: string) => t.split(/\s+/).filter(Boolean);
const normaliser = (t: string) =>
  t
    .toLowerCase()
    .replace(/’/g, "'")
    .split(/[^\p{L}\p{N}'-]+/u)
    .filter(Boolean);
function tranches(t: string, n: number): Set<string> {
  const m = normaliser(t);
  const s = new Set<string>();
  for (let i = 0; i + n <= m.length; i++) s.add(m.slice(i, i + n).join(" "));
  return s;
}
/** Part de tranches de mots communes (indice de Jaccard) entre deux textes. */
function ressemblance(a: string, b: string, n = 3): number {
  const x = tranches(a, n);
  const y = tranches(b, n);
  let commun = 0;
  for (const t of x) if (y.has(t)) commun++;
  return commun / (x.size + y.size - commun || 1);
}
const PAIRES = FICHES.flatMap((a, i) => FICHES.slice(i + 1).map((b) => [a, b] as const));

describe("lot transformation : données et fichiers", () => {
  it("24 fiches, une par visuel source, slugs « axion-ia-<message>-carre » sans nom de personne", () => {
    const sources = readdirSync(join(DOSSIER, "sources")).filter((f) => f.endsWith(".jpg"));
    expect(sources).toHaveLength(24);
    expect(FICHES).toHaveLength(24);
    expect(new Set(FICHES.map((f) => f.slug)).size).toBe(24);
    for (const f of FICHES) {
      expect(f.slug, f.slug).toMatch(/^axion-ia-[a-z0-9-]+-carre$/);
      expect(f.slug).not.toMatch(/williams|jullin/);
      expect([f.width, f.height, f.module]).toEqual([1080, 1080, "proposition"]);
    }
  });

  it("le semeur lit ce lot (lireFichesTransfo)", () => {
    expect(seed.lireFichesTransfo().map((f) => f.slug)).toEqual(FICHES.map((f) => f.slug));
  });

  it("webp, avif et miniature présents, XMP posé, aucune marque C2PA", () => {
    for (const { slug } of FICHES) {
      for (const suffixe of [".webp", ".avif", "-thumb.webp"]) {
        expect(existsSync(join(RACINE, "public", "images", `${slug}${suffixe}`)), slug).toBe(true);
      }
      const webp = readFileSync(join(RACINE, "public", "images", `${slug}.webp`)).toString(
        "latin1",
      );
      expect(webp, slug).toContain("creativecommons.org/licenses/by/4.0");
      for (const suffixe of [".webp", ".avif", "-thumb.webp"]) {
        const brut = readFileSync(join(RACINE, "public", "images", `${slug}${suffixe}`)).toString(
          "latin1",
        );
        expect(brut, `${slug}${suffixe}`).not.toMatch(/c2pa|jumbf|contentauth/i);
      }
    }
  });

  it("le texte lu dans chaque image est transcrit, sans promesse ni montant", () => {
    for (const f of FICHES) {
      const t = TRANSCRIPTIONS.find((x) => x.slug === f.slug);
      expect(t?.texte, f.slug).toBe(f.texteImage);
      expect(t?.texte).toMatch(/^Axion-IA\.com\. /);
    }
  });
});

describe("lot transformation : chaque page est unique et de forte valeur", () => {
  it("textes complets, bornés, sans mot interdit, ni jargon (règles du dépôt)", () => {
    for (const { slug, fiche: f } of FICHES) {
      for (const k of ["title", "alt", "caption", "description", "aiSummary", "metaTitle"]) {
        expect(typeof f[k] === "string" && f[k].trim().length > 0, `${slug}.${k}`).toBe(true);
      }
      const tout = JSON.stringify({ ...f, alt: undefined });
      expect(tout, slug).not.toMatch(INTERDIT);
      expect(f.metaTitle.length, slug).toBeLessThanOrEqual(65);
      expect(f.metaDescription.length, slug).toBeLessThanOrEqual(160);
      expect(f.caption.length, slug).toBeLessThanOrEqual(500);
      expect(f.description, slug).toContain("Axion-IA.com");
      expect(JSON.stringify(f), slug).not.toMatch(/Axion-IA(?!\.com)/);
      expect(regles.controlerFiche({ ...f, faq: undefined }, { slug }), slug).toBeNull();
      const faq = f.faq.map((q: any) => `${q.question} ${q.reponse}`).join(" ");
      for (const re of [
        regles.JARGON,
        regles.INTERDITS_ROBOT,
        regles.FORBIDDEN_CLAIMS_HORS_GRENOBLE,
      ])
        expect(faq, slug).not.toMatch(re);
      expect(liensDeFiche(f.liens, "fr").length, slug).toBe(f.liens.length);
      expect(f.liens.length, slug).toBeGreaterThanOrEqual(3);
    }
  });

  it("voix : jamais « Williams Jullin » seul, jamais de témoignage ni de client nommé", () => {
    for (const { slug, fiche: f } of FICHES) {
      const texte = JSON.stringify(f);
      for (const m of texte.matchAll(/Williams Jullin/g)) {
        expect(texte.slice(m.index, m.index + 40), slug).toMatch(
          /^Williams Jullin et ses collaborateurs/,
        );
      }
      expect(texte, slug).not.toMatch(
        /témoign|nous a confi|selon notre client|a économisé|a gagné/i,
      );
      expect(texte, slug).not.toMatch(
        /\b(?:le meilleur|numéro un|leader|incomparable|révolutionn)/i,
      );
    }
  });

  it("au moins 300 mots par page, quatre questions valides, un exemple concret et la mise en place", () => {
    for (const { slug, fiche: f } of FICHES) {
      const faq = lireFaqFiche(
        f.faq.map((q: any) => ({ question: q.question, reponse: q.reponse })),
      );
      expect(faq, slug).not.toBeNull();
      expect(faq, slug).toHaveLength(4);
      const total =
        mots(f.description).length +
        f.faq.reduce(
          (n: number, q: any) => n + mots(q.question).length + mots(q.reponse).length,
          0,
        );
      expect(total, slug).toBeGreaterThanOrEqual(300);
      expect(f.description, slug).toMatch(/Imaginons|Prenons/);
      expect(f.description, slug).toMatch(/audit|formation|mise en place sur mesure/);
      expect(f.description, slug).toMatch(/Point de vigilance/);
    }
  });

  it("refuse deux descriptions trop semblables", () => {
    for (const [a, b] of PAIRES) {
      expect(
        ressemblance(a.fiche.description, b.fiche.description),
        `${a.slug} / ${b.slug}`,
      ).toBeLessThan(0.12);
    }
  });

  it("refuse deux FAQ trop semblables (questions, réponses, jeu entier)", () => {
    const questions = FICHES.flatMap((f) =>
      f.fiche.faq.map((q: any) => normaliser(q.question).join(" ")),
    );
    expect(new Set(questions).size).toBe(questions.length);
    for (const [a, b] of PAIRES) {
      const ta = a.fiche.faq.map((q: any) => `${q.question} ${q.reponse}`).join(" ");
      const tb = b.fiche.faq.map((q: any) => `${q.question} ${q.reponse}`).join(" ");
      expect(ressemblance(ta, tb), `${a.slug} / ${b.slug}`).toBeLessThan(0.1);
      for (const qa of a.fiche.faq)
        for (const qb of b.fiche.faq) {
          expect(ressemblance(qa.question, qb.question, 2), `${qa.question}`).toBeLessThan(0.5);
          expect(ressemblance(qa.reponse, qb.reponse), `${qa.question}`).toBeLessThan(0.4);
        }
    }
  });

  it("titres, descriptions courtes et mots-clés distincts", () => {
    for (const k of ["title", "metaTitle", "metaDescription", "caption", "keywordsPrimary"]) {
      const v = FICHES.map((f) => f.fiche[k] as string);
      expect(new Set(v).size, k).toBe(v.length);
    }
  });
});

describe("lot transformation : classement par familles", () => {
  it("cinq familles, 4 à 6 vitrines chacune, les 24 slugs classés une seule fois", () => {
    const familles = THEMES.filter((t) => t.cle.startsWith("transformation-"));
    expect(familles.map((t) => t.titre)).toEqual([
      "Charges et coûts",
      "Marge et rentabilité",
      "Chiffre d'affaires et ventes",
      "Productivité",
      "Transformation",
    ]);
    const classes = familles.flatMap((t) => VITRINES[t.cle] ?? []);
    for (const t of familles) {
      expect(VITRINES[t.cle]?.length, t.cle).toBeGreaterThanOrEqual(4);
      expect(VITRINES[t.cle]?.length, t.cle).toBeLessThanOrEqual(6);
    }
    expect([...classes].sort()).toEqual(FICHES.map((f) => f.slug).sort());
    expect(Object.keys(THEME_DES_IMAGES).some((s) => classes.includes(s))).toBe(false);
  });
});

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

describe("lot transformation : semis en création seule", () => {
  it("crée tout, avec FAQ, liens et dimensions réelles ; un second passage ne modifie rien", async () => {
    const db = fauxClient();
    expect(await seed.semerFiches(db, FICHES, MUET)).toEqual({
      crees: 24,
      ignores: 0,
      erreurs: 0,
      attente: 0,
    });
    for (const f of FICHES) {
      const img = db.images.find((i) => i.slug === f.slug)!;
      const tr = db.traductions.find((t) => t.imageId === img.id)!;
      expect(tr.metaTitle).toBe(f.fiche.metaTitle);
      expect(tr.faq).toHaveLength(4);
      expect(tr.liens).toEqual(f.fiche.liens);
      expect([img.width, img.height]).toEqual([1080, 1080]);
    }
    const avant = JSON.stringify([db.images, db.traductions]);
    expect(await seed.semerFiches(db, FICHES, MUET)).toEqual({
      crees: 0,
      ignores: 24,
      erreurs: 0,
      attente: 0,
    });
    expect(JSON.stringify([db.images, db.traductions])).toBe(avant);
  });
});
