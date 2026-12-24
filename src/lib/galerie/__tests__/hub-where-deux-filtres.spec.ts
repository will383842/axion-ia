import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const page = readFileSync(path.join(process.cwd(), "src/app/[locale]/galerie/page.tsx"), "utf8");
const buildWhere = page.slice(
  page.indexOf("function buildWhere"),
  page.indexOf("function pageHref"),
);

describe("buildWhere du hub /galerie", () => {
  it("n'a qu'une seule propriété AND (deux AND = TS1117, le second écrase le premier)", () => {
    expect(buildWhere.match(/^\s*AND\s*:/gm) ?? []).toHaveLength(1);
  });

  it("exige À LA FOIS les images retirées et les images masquées, sans écarter Grenoble", () => {
    // Le même AND porte aussi les fiches noindex et les filtres thème / région.
    const and = buildWhere.slice(buildWhere.search(/^\s*AND\s*:/m));
    expect(and).toContain("SANS_IMAGES_RETIREES");
    expect(and).toContain("SANS_IMAGES_MASQUEES");
    expect(buildWhere).not.toMatch(/grenobl/i);
  });

  it("liste, total (count) et métadonnées passent par ce même where", () => {
    // Les vues (thème, région comprises) passent par `whereDeVue`, qui appelle `buildWhere`.
    expect(
      page.match(/buildWhere\(filters, locale, idsNoindex(, ids)?\)/g)?.length,
    ).toBeGreaterThanOrEqual(2);
    expect(page).toContain("prisma.imageAsset.count({ where })");
    expect(page).toMatch(/findMany\(\{\s*where,/);
  });
});
