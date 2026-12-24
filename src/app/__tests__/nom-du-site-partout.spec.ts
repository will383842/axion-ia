// @vitest-environment node
/**
 * Le nom du site s'écrit « Axion-IA.com » dans les nœuds et métadonnées lus par les moteurs
 * (WebSite, Organization, og:site_name, manifeste, auteur des documents). « Axion-IA » seul n'est
 * admis que comme nom alternatif. La raison sociale « AXION IA SAS » (legalName) ne bouge pas.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import manifest from "@/app/manifest";
import { buildPersonWilliamsJsonLd } from "@/lib/seo/williams-person";

const NU = /Axion-IA(?!\.com)/;

/** Sources qui produisent des métadonnées ou du JSON-LD (hors console, hors tests). */
function sources(dossier: string): string[] {
  return readdirSync(path.join(process.cwd(), dossier), { withFileTypes: true }).flatMap((e) => {
    const chemin = `${dossier}/${e.name}`;
    if (e.isDirectory())
      return e.name === "__tests__" || e.name === "(admin)" ? [] : sources(chemin);
    return /\.tsx?$/.test(e.name) && !/\.(spec|test)\./.test(e.name) ? [chemin] : [];
  });
}

/** Une clé de nom ou de signature dont la valeur écrite est la marque sans « .com ». */
const CLE_NOM_NU =
  /\b(?:siteName|applicationName|site_name|creator|publisher|author)\b["']?\s*[:=]\s*\{?\s*(?:(["'`])Axion-?IA\1|BRAND\.name\b(?!\}?\.com))/;

describe("nom du site « Axion-IA.com »", () => {
  it("le contrôle attrape ce qu'il doit attraper", () => {
    for (const l of ['author="Axion-IA"', "siteName: BRAND.name,", 'creator: "AxionIA"'])
      expect(l).toMatch(CLE_NOM_NU);
    for (const l of ['siteName: "Axion-IA.com",', "publisher: `${BRAND.name}.com`"])
      expect(l).not.toMatch(CLE_NOM_NU);
  });

  it("aucune métadonnée de nom ou de signature ne porte « Axion-IA » seul", () => {
    const fautes = ["src/app", "src/lib", "src/components", "src/server"]
      .flatMap(sources)
      .flatMap((f) =>
        readFileSync(f, "utf8")
          .split("\n")
          .filter((l) => CLE_NOM_NU.test(l))
          .map((l) => `${f}: ${l.trim()}`),
      );
    expect(fautes).toEqual([]);
  });

  it("le manifeste ne porte jamais « Axion-IA » seul", () => {
    expect(JSON.stringify(manifest())).not.toMatch(NU);
  });

  it("la fiche du fondateur nomme le lieu de travail avec le nom du site", () => {
    expect(JSON.stringify(buildPersonWilliamsJsonLd())).not.toMatch(NU);
  });
});
