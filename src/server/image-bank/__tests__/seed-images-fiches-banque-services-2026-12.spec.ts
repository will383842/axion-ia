/* eslint-disable @typescript-eslint/no-explicit-any -- faux client Prisma */
// @vitest-environment node
//
// Lot « banque services 2026-12 » : 8 bannières (Journée IA et Transformation par l'IA).
// Données lues dans docs/image-bank/banque-services-2026-12/fiches.json, via SEED_FICHES_FILE.
// Le lot est branché dans le semeur (LOTS_SUPPLEMENTAIRES de scripts/seed-images.cjs) et copié par
// le workflow image-bank-seed.yml ; le branchement est testé dans
// tests/unit/seo/seed-images-lots-supplementaires.spec.ts.

import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { controlerFiche } from "../reecriture/controles-fiche";
import { liensDeFiche } from "../services/image-liens.service";

const RACINE = process.cwd();
const DOSSIER = join(RACINE, "docs", "image-bank", "banque-services-2026-12");
const CHEMIN = join(DOSSIER, "fiches.json");

// Écartées avant rédaction : voir « Images écartées » dans le corps de PR.
const ECARTEES = [
  "journee-ia-gains-identifies", // montant et garantie de remboursement gravés dans l'image
  "journee-ia-bras-droit-courriers", // fonctions prêtées au Bras droit IA (src/content/bras-droit-ia.ts)
  "journee-ia-kit-conformite", // « kit conformité » absent de l'offre publique
];

process.env.SEED_FICHES_FILE = CHEMIN;
const seed = createRequire(import.meta.url)(join(RACINE, "scripts", "seed-images.cjs")) as {
  semerFiches: (
    db: unknown,
    fiches: unknown[],
    journal?: { log: () => void; error: () => void },
  ) => Promise<{ crees: number; ignores: number; erreurs: number; attente: number }>;
  lireFiches: () => Fiche[];
};

type Fiche = {
  slug: string;
  module: string;
  villeSlug: string | null;
  texteImage?: string;
  width: number;
  height: number;
  copyright: string;
  fiche: Record<string, any>;
};
const FICHES = seed.lireFiches();
const MUET = { log: () => undefined, error: () => undefined };

const mots = (t: string) =>
  new Set(
    t
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .split(/[^a-z0-9]+/)
      .filter((m) => m.length > 3),
  );
function similarite(a: string, b: string): number {
  const x = mots(a);
  const y = mots(b);
  // Moins de quatre mots significatifs : trop court pour qu'un recoupement veuille dire quelque chose.
  if (Math.min(x.size, y.size) < 4) return 0;
  let commun = 0;
  for (const m of x) if (y.has(m)) commun++;
  return commun / Math.max(1, Math.min(x.size, y.size));
}

describe("lot banque services 2026-12 : données", () => {
  it("8 fiches uniques, fichiers présents, dimensions réelles de la bannière", () => {
    expect(FICHES).toHaveLength(8);
    expect(new Set(FICHES.map((f) => f.slug)).size).toBe(8);
    for (const f of FICHES) {
      for (const suffixe of [".webp", ".avif", "-thumb.webp"]) {
        expect(existsSync(join(RACINE, "public", "images", `${f.slug}${suffixe}`)), f.slug).toBe(
          true,
        );
      }
      expect([f.width, f.height], f.slug).toEqual([1200, 630]);
      expect(f.slug, f.slug).toMatch(/^axion-ia-[a-z0-9-]+-banniere$/);
      expect(f.slug, f.slug).not.toMatch(/williams|jullin|prix/);
    }
    for (const e of ECARTEES)
      expect(
        FICHES.some((f) => f.slug.includes(e)),
        e,
      ).toBe(false);
  });

  it("le contrôleur de la chaîne de réécriture ne trouve aucun manquement", () => {
    for (const f of FICHES) {
      const manquements = controlerFiche(f.fiche as never, {
        slug: f.slug,
        module: f.module as never,
        villeSlug: f.villeSlug ?? null,
        ...(f.texteImage ? { texteImage: f.texteImage } : {}),
      });
      expect(manquements, f.slug).toEqual([]);
    }
  });

  it("textes complets, avec « Axion-IA.com », sans mot interdit, liens valides", () => {
    const interdit =
      /!|réseau|générée? par IA|garanti|freelance|gratuit|offert|indépendant|mise en relation|Grenoble|sans discussion|5 fois|€|\bprix\b|\d+ ?%/i;
    for (const { slug, fiche: f } of FICHES) {
      const brut = JSON.stringify(f);
      expect(brut, slug).not.toMatch(interdit);
      expect(brut, slug).not.toMatch(/Axion-IA(?!\.com)(?!\s*SAS)/);
      expect(brut, slug).not.toMatch(/Williams Jullin (?!et ses collaborateurs)/);
      expect(f.metaTitle.length, slug).toBeLessThanOrEqual(65);
      expect(f.metaDescription.length, slug).toBeLessThanOrEqual(160);
      expect(f.faq, slug).toHaveLength(4);
      expect(liensDeFiche(f.liens, "fr").length, slug).toBe(f.liens.length);
    }
  });

  it("chaque page compte au moins 300 mots (description, légende, résumé, questions)", () => {
    for (const { slug, fiche: f } of FICHES) {
      const texte = [
        f.description,
        f.caption,
        f.aiSummary,
        ...f.faq.map((q: { question: string; reponse: string }) => `${q.question} ${q.reponse}`),
      ].join(" ");
      expect(texte.split(/\s+/).filter(Boolean).length, slug).toBeGreaterThanOrEqual(300);
    }
  });

  it("aucune paire de fiches n'a deux textes ou deux questions trop semblables", () => {
    const seuils = { description: 0.45, aiSummary: 0.4, metaDescription: 0.4, caption: 0.35 };
    for (let i = 0; i < FICHES.length; i++) {
      for (let j = i + 1; j < FICHES.length; j++) {
        const a = FICHES[i]!;
        const b = FICHES[j]!;
        const paire = `${a.slug} / ${b.slug}`;
        for (const [champ, seuil] of Object.entries(seuils)) {
          expect(similarite(a.fiche[champ], b.fiche[champ]), `${champ} ${paire}`).toBeLessThan(
            seuil,
          );
        }
        expect(a.fiche.keywordsPrimary, `mot-clé ${paire}`).not.toBe(b.fiche.keywordsPrimary);
        for (const qa of a.fiche.faq as { question: string; reponse: string }[]) {
          for (const qb of b.fiche.faq as { question: string; reponse: string }[]) {
            expect(similarite(qa.question, qb.question), `${paire} : ${qa.question}`).toBeLessThan(
              0.55,
            );
            expect(similarite(qa.reponse, qb.reponse), `${paire} : ${qa.question}`).toBeLessThan(
              0.45,
            );
          }
        }
      }
    }
  });

  it("aucune suite de six mots n'est reprise dans trois fiches ou plus", () => {
    const compte = new Map<string, Set<string>>();
    for (const { slug, fiche: f } of FICHES) {
      const texte = [
        f.description,
        f.aiSummary,
        ...f.faq.map((q: { reponse: string }) => q.reponse),
      ]
        .join(" ")
        .toLowerCase()
        .split(/[^\p{L}\p{N}']+/u)
        .filter(Boolean);
      for (let k = 0; k + 6 <= texte.length; k++) {
        const g = texte.slice(k, k + 6).join(" ");
        (compte.get(g) ?? compte.set(g, new Set()).get(g)!).add(slug);
      }
    }
    const trop = [...compte].filter(([, slugs]) => slugs.size >= 3).map(([g]) => g);
    expect(trop).toEqual([]);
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
      findUnique: async ({ where }: { where: { slug: string } }) =>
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
      findUnique: async () => null,
      create: async ({ data }: { data: unknown }) => data,
    },
  };
}

describe("lot banque services 2026-12 : semis en création seule", () => {
  it("crée les 8 images avec fiche complète, FAQ et liens, sans enrichissement payé", async () => {
    const db = fauxClient();
    const bilan = await seed.semerFiches(db, FICHES, MUET);
    expect(bilan).toEqual({ crees: 8, ignores: 0, erreurs: 0, attente: 0 });
    for (const f of FICHES) {
      const img = db.images.find((i) => i.slug === f.slug)!;
      const tr = db.traductions.find((t) => t.imageId === img.id)!;
      expect(tr.metaTitle).toBe(f.fiche.metaTitle);
      expect(tr.faq).toHaveLength(4);
      expect(tr.liens.length).toBeGreaterThan(0);
      expect(img.photographerName).toBeNull();
      expect(img.orientation).toBe("landscape");
    }
  });

  it("le fichier du lot est du JSON valide et lisible tel quel", () => {
    expect(() => JSON.parse(readFileSync(CHEMIN, "utf8"))).not.toThrow();
  });
});
