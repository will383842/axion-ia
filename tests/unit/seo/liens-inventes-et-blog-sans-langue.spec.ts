// @vitest-environment node
/**
 * (1) `/fr/cadrage` et `/fr/devis` : adresses inventées par la génération de texte (corps d'article en base) →
 *     elles pointent vers de VRAIES pages, jamais un 404.
 * (2) connaissances/[slug] et guides/[slug] : aucun lien `/blog/…` sans préfixe de langue (chaque lien nu coûtait une redirection).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import nextConfig from "../../../next.config";

type Regle = { source: string; destination: string };

describe("liens inventés → vraies pages", () => {
  it("/fr/cadrage → /fr/appel et /fr/devis → /fr/demande-devis, en une seule redirection permanente", async () => {
    const r = (await nextConfig.redirects!()) as (Regle & { permanent?: boolean })[];
    const cadrage = r.find((x) => x.source === "/fr/cadrage");
    const devis = r.find((x) => x.source === "/fr/devis");
    expect(cadrage?.destination).toBe("/fr/appel");
    expect(devis?.destination).toBe("/fr/demande-devis");
    expect(cadrage?.permanent).toBe(true);
    expect(devis?.permanent).toBe(true);
    // Les destinations sont de vraies pages.
    expect(existsSync(join(process.cwd(), "src/app/[locale]/appel"))).toBe(true);
    expect(existsSync(join(process.cwd(), "src/app/[locale]/demande-devis"))).toBe(true);
    // Pas de chaîne : la destination n'est pas elle-même une source.
    const sources = new Set(r.map((x) => x.source));
    expect(sources.has("/fr/appel")).toBe(false);
    expect(sources.has("/fr/demande-devis")).toBe(false);
  });
});

describe("liens /blog/ sans /fr", () => {
  it.each([
    "src/app/[locale]/connaissances/[slug]/page.tsx",
    "src/app/[locale]/guides/[slug]/page.tsx",
  ])("%s : tout href vers un article porte /fr", (f) => {
    const src = readFileSync(join(process.cwd(), f), "utf8");
    const nus = [...src.matchAll(/href\s*[:=]\s*[`"']\/blog\/[^`"']*/g)].map((m) => m[0]);
    expect(nus).toEqual([]);
  });
});
