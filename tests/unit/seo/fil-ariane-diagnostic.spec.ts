// @vitest-environment node
/**
 * N6 — /diagnostic est indexable : il porte un fil d'Ariane visible ET son JSON-LD,
 * issus du même composant serveur `<Breadcrumbs>` (donc mêmes libellés), un seul émetteur.
 * Le libellé est le nom public de la page (« Score IA TPE-PME ») : « Diagnostic IA »
 * désigne l'appel gratuit (/appel), pas cette page.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { NOM_PUBLIC } from "@/content/score-ia-pme/textes";

const SRC = readFileSync(join(process.cwd(), "src/app/[locale]/diagnostic/page.tsx"), "utf8");

describe("/diagnostic — fil d'Ariane", () => {
  it("rend un <Breadcrumbs> qui émet le JSON-LD (un seul émetteur)", () => {
    const composants = SRC.match(/<Breadcrumbs\b[^>]*>/g) ?? [];
    expect(composants).toHaveLength(1);
    expect(composants[0]).not.toMatch(/emitJsonLd=\{false\}/);
    expect(SRC).not.toMatch(/BreadcrumbList|buildBreadcrumbJsonLd/);
  });

  it("le fil pointe vers /diagnostic avec le nom public de la page", () => {
    expect(SRC).toMatch(/href:\s*"\/diagnostic"/);
    expect(SRC).toMatch(/label:\s*NOM_PUBLIC/);
    expect(NOM_PUBLIC).toBe("Score IA TPE-PME");
  });

  it("l'espace du fil est réservé en haut de page, comme sur /audit (CLS 0)", () => {
    expect(SRC).toMatch(/<Container className="border-border border-b py-3">\s*<Breadcrumbs/);
  });
});
