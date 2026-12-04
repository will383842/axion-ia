// @vitest-environment node
/**
 * Lot 17 — les pages du budget Web Vitals déclarent bien leurs données structurées.
 *
 * Analyse statique : pour chaque page de `_AUDIT/AUDIT-WEB-VITALS-2026-BUDGETS.md`, on suit
 * les imports locaux (3 niveaux) et on relève les générateurs JSON-LD réellement APPELÉS.
 * On ne descend pas dans `src/lib/seo*` : seuls les appels de la page comptent.
 * Le nœud Organization/WebSite est émis par le layout racine, pas par chaque page.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RACINE, fichiersAtteignables, signauxJsonLd, typesAnnonces } from "./_utils/pages-jsonld";

const BUDGET = readFileSync(join(RACINE, "_AUDIT/AUDIT-WEB-VITALS-2026-BUDGETS.md"), "utf8");
const ROUTES_BUDGET = [...BUDGET.matchAll(/^ {2}(\/[^\s:]*):\s*$/gm)].map((m) => m[1] ?? "");

/** Dossier de la page sous `src/app/[locale]/` pour une route du budget. */
const dossierDe = (route: string) => (route === "/" ? "" : route.slice(1));
const pageDe = (route: string) => join(RACINE, "src/app/[locale]", dossierDe(route), "page.tsx");

/**
 * Routes du budget qui n'ont PLUS de page : le budget (2026-05-08) est en retard sur le code.
 * Défaut de documentation, pas de données structurées ; à régler en rafraîchissant le budget.
 * Si une de ces routes revient, ce test le dit : retirer alors la route de la liste.
 */
const ROUTES_SANS_PAGE: Readonly<Record<string, string>> = {
  "/interventions": "aucune page à ce chemin dans src/app/[locale]",
  "/interventions/essentielle": "aucune page à ce chemin dans src/app/[locale]",
  "/audit/flash": "aucune page à ce chemin dans src/app/[locale]",
  "/reserver": "remplacée par /appel (route `/appel`, EN `/book-a-call`)",
};

/** `/` n'a pas de fil d'Ariane (c'est la racine) ; elle doit porter autre chose. */
const SANS_FIL_ARIANE = new Set(["/"]);

const routes = ROUTES_BUDGET.filter((r) => !r.startsWith("/field"));
const avecPage = routes.filter((r) => existsSync(pageDe(r)));

describe("pages du budget Web Vitals : JSON-LD déclaré", () => {
  it("le budget liste bien les 15 pages (sinon le test ne regarde plus rien)", () => {
    // 15 pages stratégiques + /appel, citée en exception dans AGENTS.md.
    expect(routes.length).toBeGreaterThanOrEqual(15);
    expect(avecPage.length).toBeGreaterThanOrEqual(10);
  });

  it("chaque route sans page est dans la liste d'exceptions commentée, et inversement", () => {
    const sansPage = routes.filter((r) => !existsSync(pageDe(r)));
    expect(sansPage.sort()).toEqual(Object.keys(ROUTES_SANS_PAGE).sort());
  });

  it.each(avecPage)("%s : une balise JSON-LD est émise", (route) => {
    const s = signauxJsonLd(fichiersAtteignables(pageDe(route)));
    expect(s.aUneBalise, `${route} n'émet aucun <JsonLd>`).toBe(true);
  });

  it.each(avecPage.filter((r) => !SANS_FIL_ARIANE.has(r)))(
    "%s : porte un BreadcrumbList",
    (route) => {
      const types = typesAnnonces(signauxJsonLd(fichiersAtteignables(pageDe(route))));
      expect(types.has("BreadcrumbList"), `${route} sans fil d'Ariane`).toBe(true);
    },
  );

  it("l'accueil porte au moins un WebPage ou une FAQPage", () => {
    const types = typesAnnonces(signauxJsonLd(fichiersAtteignables(pageDe("/"))));
    expect(types.has("WebPage") || types.has("FAQPage")).toBe(true);
  });
});

describe("l'analyseur lui-même échoue d'abord sur un cas faux connu", () => {
  const dossier = mkdtempSync(join(tmpdir(), "jsonld-pages-"));
  mkdirSync(join(dossier, "faux"), { recursive: true });
  const fautive = join(dossier, "faux", "page.tsx");
  writeFileSync(fautive, "export default function P() { return <main>Rien</main>; }\n");
  const bonne = join(dossier, "faux", "bonne.tsx");
  writeFileSync(
    bonne,
    `import { buildBreadcrumbJsonLd } from "x";
     export default function P() { return <JsonLd data={buildBreadcrumbJsonLd({})} />; }\n`,
  );
  const commentee = join(dossier, "faux", "commentee.tsx");
  writeFileSync(
    commentee,
    `// buildBreadcrumbJsonLd( ... ) retiré\nexport default function P() { return null; }\n`,
  );

  it("une page sans JSON-LD est vue comme telle", () => {
    const s = signauxJsonLd(fichiersAtteignables(fautive));
    expect(s.aUneBalise).toBe(false);
    expect(typesAnnonces(s).has("BreadcrumbList")).toBe(false);
  });

  it("un générateur cité seulement en commentaire ne compte pas", () => {
    expect(
      typesAnnonces(signauxJsonLd(fichiersAtteignables(commentee))).has("BreadcrumbList"),
    ).toBe(false);
  });

  it("un vrai appel est vu", () => {
    const s = signauxJsonLd(fichiersAtteignables(bonne));
    expect(s.aUneBalise).toBe(true);
    expect(typesAnnonces(s).has("BreadcrumbList")).toBe(true);
  });
});
