/**
 * Décision du propriétaire (04/12/2026) : « généré par IA » n'apparaît NULLE PART comme mention
 * sur les pages, images et contenus du site (texte visible, alt, title, méta, OG, JSON-LD,
 * llms.txt, FR et EN). Ce test est l'ANTI-RETOUR.
 *
 * Ne sont PAS des mentions, et ne sont donc pas scannés : l'IA comme SUJET (FAQ sur le droit des
 * contenus générés par IA, formations, articles, CGV, consignes internes, banned-phrases,
 * base de connaissances du générateur, console d'administration) et la mention vidéo
 * (`src/server/videos/mention-ia.ts`, libellé AI Act art. 50 laissé en l'état, à trancher
 * séparément).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = path.resolve(__dirname, "../../..");

function fichiers(dossier: string): string[] {
  const sortie: string[] = [];
  for (const nom of readdirSync(path.join(RACINE, dossier))) {
    const rel = `${dossier}/${nom}`;
    if (statSync(path.join(RACINE, rel)).isDirectory()) {
      if (nom === "__tests__" || nom === "node_modules") continue;
      sortie.push(...fichiers(rel));
    } else if (/\.(tsx?|json|xml)$/.test(nom) && !/\.(spec|test)\./.test(nom)) {
      sortie.push(rel);
    }
  }
  return sortie;
}

const NON_ADMIN = (f: string) => !/\(admin\)|\/admin\//.test(f);

/** Surfaces servies où l'IA n'est jamais le sujet (le sujet vit dans formations/, keywords/, legal.ts…). */
const SURFACES = [
  ...fichiers("src/app").filter(NON_ADMIN),
  ...fichiers("src/components"),
  ...fichiers("src/content/equipe"),
  ...fichiers("src/lib/seo"),
  "src/lib/seo-content-gen-factories.ts",
  "src/lib/seo.ts",
  "src/content/legal.ts",
  "src/content/transversal.ts",
  "prisma/seeds/content-gen/author-profile.ts",
  "prisma/seeds/blog-fs-bootstrap.ts",
];

/** `aiGenerated: true` du seed = colonne en base (affiche l'encadré de la fiche), pas du JSON-LD. */
const COLONNE_EN_BASE = "prisma/seeds/content-gen/author-profile.ts";

/** Formulations de mention (jamais de sujet) : portrait / persona / synthèse / drapeau JSON-LD. */
const INTERDITS: Array<[string, RegExp]> = [
  [
    "portrait ou image « générée par IA »",
    /(portrait|illustration|photo|image)s?[^.\n`"]{0,40}g[ée]n[ée]r[ée]e?s?\s+par\s+(l['’]\s?)?IA/i,
  ],
  ["« portrait synthétique »", /portrait synth[ée]tique|synth[ée]tique g[ée]n[ée]r[ée]/i],
  ["persona « générée par IA »", /persona[^.\n`"]{0,30}g[ée]n[ée]r[ée]e?\s+par\s+(l['’]\s?)?IA/i],
  [
    "« synthèse générée / rédigée par IA »",
    /synth[èe]se (g[ée]n[ée]r[ée]e|r[ée]dig[ée]e) par (l['’]\s?)?IA/i,
  ],
  ["« produits par IA générative »", /produits? par (une? )?IA g[ée]n[ée]rative/i],
  [
    "« AI-generated » (summary, persona, portrait, content)",
    /AI[- ]generated (summary|editorial|persona|portrait|content|image)/i,
  ],
  [
    "« rédigé par une IA générative »",
    /r[ée]dig[ée]e?s? par (une? )?(IA|mod[èe]les? d'IA) g[ée]n[ée]rative/i,
  ],
  ["« portrait IA disclosed »", /portrait IA disclosed|AI-disclosed portrait/i],
  ["drapeau JSON-LD AIGeneratedContent", /AIGeneratedContent/],
  ["drapeau JSON-LD aiGenerated: true", /\baiGenerated:\s*true\b/],
  ["commentaire sitemap aiGenerated", /aiGenerated:true/],
];

describe("aucune mention « généré par IA » sur les surfaces servies", () => {
  it("scanne bien un nombre significatif de fichiers", () => {
    expect(SURFACES.length).toBeGreaterThan(100);
  });

  for (const [nom, motif] of INTERDITS) {
    it(`aucune occurrence de : ${nom}`, () => {
      const fautes: string[] = [];
      for (const f of SURFACES) {
        if (f === COLONNE_EN_BASE && /aiGenerated/.test(motif.source)) continue;
        const lignes = readFileSync(path.join(RACINE, f), "utf8").split("\n");
        lignes.forEach((l, i) => {
          if (motif.test(l)) fautes.push(`${f}:${i + 1}`);
        });
      }
      expect(fautes).toEqual([]);
    });
  }
});

describe("fiche de Manon : personnage éditorial fictif", () => {
  const seed = readFileSync(
    path.join(RACINE, "prisma/seeds/content-gen/author-profile.ts"),
    "utf8",
  );
  const sql = readFileSync(
    path.join(RACINE, "prisma/migrations/20261206100000_manon_sans_mention_ia/migration.sql"),
    "utf8",
  );
  const code = (s: string) =>
    s
      .split("\n")
      .filter((l) => !l.trim().startsWith("--"))
      .join("\n");

  it("le seed dit « personnage éditorial fictif »", () => {
    expect(seed).toContain("Manon est un personnage éditorial fictif d'Axion-IA");
    expect(seed).toContain("rédigés avec l'aide de l'IA");
  });

  it("la migration ne fait que des UPDATE ciblés sur manon : ni suppression ni création", () => {
    const c = code(sql);
    expect(c).not.toMatch(/\b(DELETE|DROP|INSERT|TRUNCATE|ALTER|CREATE)\b/i);
    const updates = c.match(/UPDATE "author_profiles"/g) ?? [];
    expect(updates).toHaveLength(3);
    expect(c.match(/WHERE "slug" = 'manon'/g)).toHaveLength(3);
  });

  it("la migration est idempotente : chaque UPDATE se garde sur l'ancienne phrase", () => {
    const c = code(sql);
    for (const bloc of c.split("UPDATE ").slice(1)) {
      expect(bloc).toMatch(/AND \(?"(bioMd|personaDisclaimer|photoAlt)"( LIKE| ILIKE| =)/);
    }
  });

  it("la migration est postérieure à toutes les migrations présentes lors de son écriture", () => {
    // 20261206090000_apporteur_connexions est la plus récente de main à ce moment ; aucune exclusion.
    const nom = "20261206100000_manon_sans_mention_ia";
    const autres = readdirSync(path.join(RACINE, "prisma/migrations")).filter(
      (n) => /^\d{14}_/.test(n) && n !== nom && n <= "20261206090000",
    );
    expect(autres.length).toBeGreaterThan(100);
    expect(autres.some((n) => n.startsWith("20261205130000_"))).toBe(true);
    for (const n of autres) expect(n < nom, n).toBe(true);
  });

  it("le texte alternatif est corrigé quelle que soit la version historique (mai ou 08/11)", () => {
    const c = code(sql);
    expect(c).toMatch(/"photoAlt" ILIKE '%généré par IA%'/);
    for (const ancien of [
      "Manon — portrait synthétique généré par IA, plume éditoriale fictive d'Axion-IA",
      "Manon — portrait synthétique généré par IA, plume IA d'Axion-IA",
    ]) {
      expect(ancien).toMatch(/généré par IA/i);
    }
  });
});
