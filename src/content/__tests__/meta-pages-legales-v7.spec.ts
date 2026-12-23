/**
 * Méta des pages légales et de conformité (V7) : longueurs, unicité, mots exigés.
 * Bornes du script `scripts/seo/controle-metadonnees.mjs` : titre 30-60,
 * description 70-160. Aucune borne n'est assouplie ici.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { getLegal, type LegalSlug } from "@/content/legal";

const SLUGS: LegalSlug[] = [
  "mentions-legales",
  "conditions-generales",
  "politique-confidentialite",
  "cookies",
  "rgpd",
  "reclamations",
  "reglement-interieur",
];

/**
 * Hors lot (non appliqué) : la description de `conditions-generales` et celle de
 * `reglement-interieur` sont comprises dans l'empreinte SHA-256 du texte (cliquets
 * `cgv-version.spec.ts` et `reglement-interieur-date-suit-le-texte.spec.ts`, sceau
 * de signature des devis). Les changer exige une décision de Will sur la version.
 */
const HORS_LOT = new Set<LegalSlug>(["conditions-generales", "reglement-interieur"]);

const metas = SLUGS.filter((s) => !HORS_LOT.has(s)).map((slug) => ({
  slug,
  ...getLegal(slug).fr.metaSeo,
}));

/** Pages dont le titre est écrit sans marque (le gabarit « %s · Axion-IA » l'ajoute). */
const PAGES_GABARIT = ["sous-processeurs", "transparence", "corrections"].map((dir) => {
  const src = readFileSync(join(process.cwd(), "src/app/[locale]", dir, "page.tsx"), "utf8");
  const fr = (src.match(/title:\s*isFr\s*\?\s*"([^"]+)"/) ?? [])[1] ?? "";
  const desc = (src.match(/description:\s*isFr\s*\?\s*"([^"]+)"/) ?? [])[1];
  return { dir, titre: `${fr} · Axion-IA`, brut: fr, desc };
});

describe("méta des pages légales (V7)", () => {
  it.each(metas)("$slug : titre 30-60 et description 70-160", ({ title, description }) => {
    expect(title.length).toBeGreaterThanOrEqual(30);
    expect(title.length).toBeLessThanOrEqual(60);
    expect(description.length).toBeGreaterThanOrEqual(70);
    expect(description.length).toBeLessThanOrEqual(160);
  });

  it("titres et descriptions uniques entre pages légales et de conformité", () => {
    const titres = [...metas.map((m) => m.title), ...PAGES_GABARIT.map((p) => p.titre)];
    const descs = [
      ...metas.map((m) => m.description),
      ...PAGES_GABARIT.filter((p) => p.desc).map((p) => p.desc as string),
    ];
    expect(new Set(titres).size).toBe(titres.length);
    expect(new Set(descs).size).toBe(descs.length);
  });

  it.each(PAGES_GABARIT)(
    "$dir : titre sans marque écrite, longueur 30-60 une fois suffixé",
    (p) => {
      expect(p.brut).not.toMatch(/Axion-IA/);
      expect(p.titre.length).toBeGreaterThanOrEqual(30);
      expect(p.titre.length).toBeLessThanOrEqual(60);
    },
  );

  it.each(PAGES_GABARIT.filter((p) => p.desc))("$dir : description 70-160", (p) => {
    expect((p.desc as string).length).toBeGreaterThanOrEqual(70);
    expect((p.desc as string).length).toBeLessThanOrEqual(160);
  });

  it("/cookies : la méta n'affirme plus « aucun cookie publicitaire »", () => {
    expect(getLegal("cookies").fr.metaSeo.description).not.toMatch(/aucun cookie publicitaire/i);
  });

  it("/sous-processeurs : pas de promesse « exhaustive » dans la méta", () => {
    const p = PAGES_GABARIT.find((x) => x.dir === "sous-processeurs");
    expect(p?.desc).not.toMatch(/exhaustiv/i);
  });
});
