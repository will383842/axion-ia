// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { LienSimple } from "@/components/nav/LienSimple";

vi.mock("@/i18n/navigation", () => ({
  getPathname: ({ href, locale }: { href: string; locale: string }) => `/${locale}${href}`,
}));

const lire = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8");

describe("longues listes de liens : <a> serveur", () => {
  it("LienSimple rend un <a> au chemin localisé, attributs tels quels", () => {
    const html = renderToStaticMarkup(
      createElement(
        LienSimple,
        {
          href: "/implantations/ile-de-france/paris" as never,
          locale: "fr",
          className: "c",
          "data-cta-tracking": "t",
        } as never,
        "Paris",
      ),
    );
    expect(html).toBe(
      '<a class="c" data-cta-tracking="t" href="/fr/implantations/ile-de-france/paris">Paris</a>',
    );
    expect(lire("src/components/nav/LienSimple.tsx")).not.toMatch(/use client|prefetch=/);
  });

  it("les listes de villes et de régions n'utilisent plus le Link client", () => {
    expect(lire("src/components/ville/VilleCommunesProches.tsx")).not.toMatch(/<Link\b/);
    for (const [fichier, motifs] of [
      [
        "src/app/[locale]/implantations/[region]/page.tsx",
        ["{liste.map((v) => (", "{principales.map((v) => ("],
      ],
      [
        "src/app/[locale]/implantations/page.tsx",
        ["{REGIONS.map((region) => (", "{principales.map("],
      ],
      [
        "src/app/[locale]/implantations/_v2027/CorpsRegion.tsx",
        ["{principales.map((v) => (", "{liste.map((v) => (", "{region.departements.map((c) => ("],
      ],
      [
        "src/app/[locale]/implantations/_v2027/CorpsHub.tsx",
        ["{regionsAffichees.map((r, i) => (", "{villes.map((v) => ("],
      ],
    ] as const) {
      const source = lire(fichier);
      for (const motif of motifs) {
        const debut = source.indexOf(motif);
        expect(debut, `${fichier} : ${motif}`).toBeGreaterThan(-1);
        const liste = source.slice(debut, source.indexOf("</ul>", debut));
        expect(liste, `${fichier} : ${motif}`).toMatch(/<LienSimple\b|<a\b/);
        expect(liste, `${fichier} : ${motif}`).not.toMatch(/<Link\b/);
      }
    }
  });
});
