import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const RACINE = join(__dirname, "..", "..", "..");
const lire = (f: string) => readFileSync(join(RACINE, f), "utf8");
const sansCommentaires = (t: string) =>
  t
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((l) => !/^\s*\/\//.test(l))
    .join("\n");

const PAGE = "src/app/[locale]/formations/page.tsx";
const ENTREPRISE = "src/app/[locale]/formations/entreprise/page.tsx";

describe("formations : zone R11", () => {
  const t = sansCommentaires(lire(PAGE));

  it("aucune mention de la métropole, de l'étranger ni d'une durée minimale", () => {
    expect(t).not.toMatch(/métropol|metropol/i);
    expect(t).not.toMatch(/Belgi|Suisse|Switzerland|Luxembourg|Qu[ée]bec|Maghreb/i);
    expect(t).not.toMatch(
      /semaine minimum|week minimum|1 sem\.? min|1 week min|12 régions|12 regions/i,
    );
    expect(t).not.toMatch(/international/i);
  });

  it("une seule réponse de zone, tirée de la source unique", () => {
    expect(t).toContain("ZONE_INTERVENTION_FR");
    expect((t.match(/id: "couverture-/g) ?? []).filter(Boolean)).toHaveLength(2); // france + formation-vs-organisme
    expect(t).not.toContain('id: "couverture-paris"');
    expect(t).not.toContain('id: "couverture-international"');
  });
});

describe("formations/entreprise : titre", () => {
  const t = sansCommentaires(lire(ENTREPRISE));

  it("séparateur « · », pas de « — » ni de « | », pas de title absolute", () => {
    const titres = t.match(/const title = isFr[\s\S]*?;/)?.[0] ?? "";
    expect(titres).toContain(" · ");
    expect(titres).not.toMatch(/ — | \| /);
    expect(t).not.toMatch(/title:\s*\{\s*absolute/);
  });
});
