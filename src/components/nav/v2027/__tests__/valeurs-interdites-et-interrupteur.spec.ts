/**
 * Refonte 2027 : le nouvel en-tête et le nouveau pied (derrière l'interrupteur) tiennent les engagements du plan
 * `PLAN-CODE-HEADER-FOOTER.md` (PR B + C) : rien de visible tant que `REFONTE` vaut « ancienne », aucune valeur
 * proscrite dans le texte, aucun prix écrit en dur, pas de page rendue dynamique par le choix, pied masqué sur le portail.
 *
 * Les fichiers sont lus SANS commentaires : les en-têtes documentent justement ce qu'ils interdisent.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { REFONTE } from "@/lib/refonte/pages";

const RACINE = process.cwd();
const DOSSIER = path.join(RACINE, "src/components/nav/v2027");
const lire = (rel: string) => readFileSync(path.join(RACINE, rel), "utf8");
const sansCommentaires = (src: string) =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/^\s*\/\/.*$/gm, "");

const SOURCES = readdirSync(DOSSIER)
  .filter((f) => /\.(tsx?|css)$/.test(f))
  .map((f) => [f, sansCommentaires(readFileSync(path.join(DOSSIER, f), "utf8"))] as const);

/** GARDE-VALEURS (PLAN-GLOBAL § e) : formes proscrites en public. */
const INTERDITS: ReadonlyArray<[string, RegExp]> = [
  ["Diagnostic IA", /diagnostic ia|ai diagnosis/i],
  ["45 min", /45 ?min/i],
  ["4 470", /4[\s  ]?470/],
  ["outre-mer", /outre-mer|overseas/i],
  ["garanti", /garanti/i],
  ["offert", /offert/i],
];

describe("interrupteur de la refonte", () => {
  it("🔴 groupe 1 : le public voit le nouvel en-tête et le nouveau pied (clés à « nouvelle »)", () => {
    expect(REFONTE.header).toBe("nouvelle");
    expect(REFONTE.footer).toBe("nouvelle");
  });

  it("le layout ne choisit que par REFONTE ou l'aperçu admin, sans cookie ni en-tête de requête", () => {
    const src = sansCommentaires(lire("src/app/[locale]/layout.tsx"));
    expect(src).toMatch(
      /const nouvelEntete =\s*\(REFONTE\.header as ChoixRefonte\) === "nouvelle" \|\| UNE_PAGE_NOUVELLE \|\| apercuRefonte/,
    );
    expect(src).toMatch(
      /const nouveauPied =\s*\(REFONTE\.footer as ChoixRefonte\) === "nouvelle" \|\| UNE_PAGE_NOUVELLE \|\| apercuRefonte/,
    );
    expect(src).toMatch(/HeaderV2027\s*\?\s*\(?\s*<HeaderV2027 \/>\s*\)?\s*:\s*\(?\s*<Header \/>/);
    expect(src).toMatch(/FooterV2027\s*\?\s*\(?\s*<FooterV2027 \/>\s*\)?\s*:\s*\(?\s*<Footer \/>/);
    expect(src).toContain("await lireApercu()");
    // 🔴 Aucun CSS nouveau pour le visiteur : aucun import STATIQUE des composants v2027 dans la mise en page.
    expect(src).not.toMatch(/^import .*nav\/v2027/m);
    expect(src).toContain('await import("@/components/nav/v2027/HeaderV2027")');
    expect(src).toContain('await import("@/components/nav/v2027/FooterV2027")');
    // Appeler `headers()` / `cookies()` ici rendrait TOUTES les pages publiques dynamiques.
    expect(src).not.toMatch(/\b(?:headers|cookies)\(\)/);
  });
});

describe("🔴 la feuille de style n'est émise que si v2027 est rendu", () => {
  it("aucun import CSS dans les composants v2027 ; la feuille est un fichier public lié par <link precedence>", () => {
    for (const f of ["HeaderV2027", "FooterV2027", "FeuilleNav2027"]) {
      const code = lire(`src/components/nav/v2027/${f}.tsx`);
      expect(code, f).not.toMatch(/import\s+["'][^"']+\.css["']/);
    }
    const feuille = lire("src/components/nav/v2027/FeuilleNav2027.tsx");
    // Écrite dans le HTML (`<style href precedence>`, repli `<link precedence>`) par FeuilleEnLigne.
    expect(lire("src/components/pages-2027/socle/feuille-en-ligne.tsx")).toContain(
      'precedence="default"',
    );
    expect(feuille).toContain("FeuilleEnLigne");
    expect(feuille).toContain("/refonte/nav-2027.css");
    expect(existsSync("public/refonte/nav-2027.css")).toBe(true);
    expect(existsSync("src/components/nav/v2027/nav-2027.css")).toBe(false);
  });
});

describe("aucune valeur proscrite dans le nouvel en-tête, le nouveau pied et le registre", () => {
  for (const [nom, motif] of INTERDITS) {
    it(`« ${nom} » est absent`, () => {
      for (const [fichier, code] of SOURCES) expect(code, fichier).not.toMatch(motif);
    });
  }
});

describe("prix : lus dans la source unique, jamais écrits en dur", () => {
  it("aucun montant en euros écrit dans les composants ni le registre", () => {
    for (const [fichier, code] of SOURCES) {
      if (fichier.endsWith(".css")) continue;
      expect(code, fichier).not.toMatch(/\d[\d\s  .,]*\s?(?:€|euros?\b)/i);
    }
  });
  it("l'en-tête lit le prix de la Journée IA dans pricing.ts", () => {
    const src = sansCommentaires(readFileSync(path.join(DOSSIER, "HeaderV2027.tsx"), "utf8"));
    expect(src).toContain("formatTierPrice(JOURNEE_IA_TIER");
    expect(src).toContain('from "@/content/pricing"');
  });
});

describe("Qualiopi et marques retirées", () => {
  it("ni Qualiopi ni CodeTrendy dans le nouvel en-tête, le pied ni le registre", () => {
    for (const [fichier, code] of SOURCES) {
      // Les lignes d'import (chemins de modules, mentions légales du NDA) ne sont pas du texte affiché.
      const texte = code.replace(/^import .*$/gm, "");
      expect(texte, fichier).not.toMatch(/qualiopi|codetrendy/i);
    }
  });
});

describe("liens vers /appel et pied", () => {
  it("🔴 tout lien vers l'appel porte prefetch={false} (en-tête et pied)", () => {
    for (const f of ["HeaderV2027.tsx", "FooterV2027.tsx"]) {
      const code = sansCommentaires(readFileSync(path.join(DOSSIER, f), "utf8"));
      const liens = [...code.matchAll(/<Link\b[^>]*?(?:ROUTES\.appel|RDV\.href)[\s\S]*?>/g)].map(
        (m) => m[0],
      );
      expect(liens.length, f).toBeGreaterThan(0);
      for (const l of liens) expect(l, f).toContain("prefetch={false}");
    }
  });
  it("le pied lit les interrupteurs (avis, cas concrets) et ne rend rien d'éteint", () => {
    const code = sansCommentaires(readFileSync(path.join(DOSSIER, "FooterV2027.tsx"), "utf8"));
    expect(code).toContain("avisPublies()");
    expect(code).toContain("CAS_CONCRETS_AFFICHES");
    expect(code).toContain("filtrer(g.liens, opts)");
  });
  it("le pied est masqué sur le portail par :has() dans la feuille, sans toucher globals.css", () => {
    const css = lire("public/refonte/nav-2027.css");
    // Jamais la sentinelle seule : l'ANCIEN pied la porte aussi, et la feuille est chargée même éteinte.
    expect(css).not.toMatch(/portail-layout\) footer\[data-chrome/);
    expect(css).toMatch(
      /body:has\(\.portail-layout\) footer\.pd-pied\s*\{\s*display:\s*none\s*!important/,
    );
  });
});

describe("hauteur de l'en-tête = maquette validée (64 px, 72 px dès 1280 px, filet compris)", () => {
  it("la feuille pose 4rem puis 4,5rem, filet de 1 px compris", () => {
    const css = sansCommentaires(lire("public/refonte/nav-2027.css")).replace(/\s+/g, " ");
    expect(css).toContain("--header-h: calc(4rem - 1px)");
    expect(css).toContain("--header-total-h: calc(var(--header-h) + 1px)");
    expect(css).toMatch(
      /@media \(min-width: 1280px\) \{ :root:has\(\.nv-hd\) \{ --header-h: calc\(4\.5rem - 1px\)/,
    );
  });
});

describe("pas de chargement hors du strict nécessaire", () => {
  it("aucun préchargement forcé (preload / fetchPriority) dans le pied", () => {
    const code = sansCommentaires(readFileSync(path.join(DOSSIER, "FooterV2027.tsx"), "utf8"));
    expect(code).not.toMatch(/preload|fetchPriority|priority/);
    expect(code).toContain('loading="lazy"');
  });
});
