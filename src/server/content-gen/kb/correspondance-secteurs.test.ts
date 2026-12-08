// @vitest-environment node
/**
 * Table « secteur de ville → secteur de page » : exhaustive, et cohérente avec les
 * `kbSectorTags` de `src/content/sectors.ts`.
 */
import { describe, expect, it } from "vitest";
import { CLIENT_SECTORS } from "@/content/sectors";
import { KB_SECTOR_TAG_SLUGS } from "@/content/knowledge/sector-tags";
import { SECTEURS_USAGES } from "@/content/villes/catalogue-usages-ia";
import {
  ETIQUETTE_KB_DES_USAGES,
  ETIQUETTES_KB_PARTAGEES,
  ETIQUETTES_KB_SANS_VILLE,
  SECTEUR_PAGE_DES_USAGES,
  secteurDePage,
} from "./correspondance-secteurs";
import { SECTOR_PAIN_MATRIX } from "./sector-pain-matrix";

const SLUGS_PAGES = new Set<string>(CLIENT_SECTORS.map((s) => s.slug));

describe("correspondance des secteurs", () => {
  it.each(SECTEURS_USAGES.map((u) => [u] as const))("« %s » a une entrée", (usage) => {
    expect(Object.prototype.hasOwnProperty.call(SECTEUR_PAGE_DES_USAGES, usage)).toBe(true);
  });

  it("n'a aucune entrée en trop", () => {
    expect(Object.keys(SECTEUR_PAGE_DES_USAGES).sort()).toEqual([...SECTEURS_USAGES].sort());
  });

  it("chaque valeur est un secteur de page ou null", () => {
    for (const [usage, secteur] of Object.entries(SECTEUR_PAGE_DES_USAGES)) {
      if (secteur !== null) expect(SLUGS_PAGES.has(secteur), usage).toBe(true);
    }
  });

  it("seuls les secteurs sans page ou d'un autre métier valent null", () => {
    const nuls = Object.entries(SECTEUR_PAGE_DES_USAGES)
      .filter(([, s]) => s === null)
      .map(([u]) => u)
      .sort();
    expect(nuls).toEqual(
      [
        "agriculture-elevage",
        "associations",
        "viticulture",
        "banque-finance",
        "assurance",
        "it-numerique",
        "logiciel-edition",
        "cybersecurite",
        "jeu-video",
        "audiovisuel",
        "formation-enseignement",
        "recherche",
        "defense",
        "aeronautique",
        "energie",
      ].sort(),
    );
  });

  it("secteurDePage rend null pour un secteur inconnu", () => {
    expect(secteurDePage("inconnu")).toBeNull();
    expect(secteurDePage("tourisme")).toBe("restauration_hotellerie");
    expect(secteurDePage("constructor")).toBeNull();
    expect(secteurDePage("toString")).toBeNull();
  });

  it("chaque secteur de page est atteint par au moins un secteur de ville (sauf RH et comptabilité)", () => {
    const atteints = new Set(Object.values(SECTEUR_PAGE_DES_USAGES));
    for (const s of CLIENT_SECTORS) {
      // Aucun secteur de ville n'y mène : leur métier n'est pas celui de ces pages.
      if (s.slug === "rh_recrutement" || s.slug === "comptabilite_finance") continue;
      expect(atteints.has(s.slug), s.slug).toBe(true);
    }
  });

  it("les étiquettes de la base de connaissances existent", () => {
    for (const tag of [
      ...Object.values(ETIQUETTE_KB_DES_USAGES),
      ...Object.keys(ETIQUETTES_KB_SANS_VILLE),
    ]) {
      expect(KB_SECTOR_TAG_SLUGS.has(tag as string), tag).toBe(true);
    }
  });

  it("une étiquette portée par un secteur de ville figure dans les kbSectorTags de son secteur de page", () => {
    for (const [usage, tag] of Object.entries(ETIQUETTE_KB_DES_USAGES)) {
      const secteur = secteurDePage(usage);
      expect(secteur, usage).not.toBeNull();
      const cible = CLIENT_SECTORS.find((s) => s.slug === secteur)!;
      expect(cible.kbSectorTags, `${usage} → ${secteur}`).toContain(tag);
    }
  });

  it("chaque kbSectorTag d'un secteur de page est rattaché à ce secteur", () => {
    for (const s of CLIENT_SECTORS) {
      for (const tag of s.kbSectorTags) {
        if (ETIQUETTES_KB_PARTAGEES.has(tag)) continue;
        const parVille = Object.entries(ETIQUETTE_KB_DES_USAGES).some(
          ([usage, t]) => t === tag && secteurDePage(usage) === s.slug,
        );
        const sansVille = ETIQUETTES_KB_SANS_VILLE[tag] === s.slug;
        expect(parVille || sansVille, `${s.slug} / ${tag}`).toBe(true);
      }
    }
  });

  it("les étiquettes de la base de connaissances sans ville renvoient à un secteur de page", () => {
    for (const [tag, secteur] of Object.entries(ETIQUETTES_KB_SANS_VILLE)) {
      expect(SLUGS_PAGES.has(secteur), tag).toBe(true);
    }
  });

  it("la matrice des douleurs porte les mêmes secteurs que les pages", () => {
    expect(new Set(SECTOR_PAIN_MATRIX.map((e) => e.secteur))).toEqual(SLUGS_PAGES);
  });
});
