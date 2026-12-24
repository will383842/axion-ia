// @vitest-environment node
/**
 * P-dc-8 — dans le JSON-LD, l'entité s'appelle « Axion-IA.com » (Organization et WebSite).
 * `BRAND.name` reste « Axion-IA » : il sert au logo, aux titres et à l'en-tête.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { BRAND } from "@/lib/brand";
import { buildOrganizationJsonLd, buildWebsiteJsonLd } from "@/lib/seo";

const SRC = resolve(__dirname, "../../..");

function fichiers(dossier: string, out: string[] = []): string[] {
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) {
      if (!/^(node_modules|__tests__|\(admin\)|generated)$/.test(nom)) fichiers(chemin, out);
    } else if (/\.tsx?$/.test(nom) && !/\.(spec|test)\.tsx?$/.test(nom)) out.push(chemin);
  }
  return out;
}

/** Un nœud Organization ou WebSite écrit avec « Axion-IA » seul ou `BRAND.name`, dans les deux ordres. */
const NOM_COURT = String.raw`name:\s*(?:"Axion-IA"|BRAND\.name)\s*[,}\n]`;
const APRES_TYPE = new RegExp(
  String.raw`(?:"@type"|type):\s*"(?:Organization|WebSite)"[^{}]{0,160}?` + NOM_COURT,
);
const AVANT_ID = new RegExp(NOM_COURT + String.raw`[^{}]{0,80}?#(?:organization|website)`);
const APRES_ID = new RegExp(String.raw`#(?:organization|website)\`[^{}]{0,80}?` + NOM_COURT);

describe("JSON-LD : nom de l'entité", () => {
  it("BRAND.name ne change pas", () => {
    expect(BRAND.name).toBe("Axion-IA");
  });

  it("WebSite et Organization : Axion-IA.com, « Axion-IA » en nom alternatif", () => {
    for (const noeud of [
      buildWebsiteJsonLd({ locale: "fr" }),
      buildOrganizationJsonLd({ locale: "fr" }),
    ]) {
      expect(noeud.name).toBe("Axion-IA.com");
      expect(noeud.alternateName).toEqual(expect.arrayContaining(["Axion-IA", "Axion IA"]));
    }
  });

  it("aucun nœud Organization / WebSite du code public ne porte le nom court", () => {
    const fautifs = fichiers(SRC).filter((f) => {
      const code = readFileSync(f, "utf8");
      return APRES_TYPE.test(code) || AVANT_ID.test(code) || APRES_ID.test(code);
    });
    expect(fautifs.map((f) => f.slice(SRC.length + 1))).toEqual([]);
  });
});
