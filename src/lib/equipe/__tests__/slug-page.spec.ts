import { describe, expect, it } from "vitest";
import { candidatsSlug } from "@/lib/equipe/console/schemas";
import { racineSlugPage } from "../regles";

const lieu = (ville: string | null, codeDepartement: string | null, afficherVille: boolean) => ({
  ville,
  codeDepartement,
  afficherVille,
});

describe("racineSlugPage (W7)", () => {
  it("ville affichée : prénom-ville", () => {
    expect(racineSlugPage("Marie", lieu("Lyon", "69", true))).toBe("marie-lyon");
  });
  it("ville masquée : prénom-département (le nom, jamais le numéro)", () => {
    expect(racineSlugPage("Marie", lieu("Lyon", "69", false))).toBe("marie-rhone");
  });
  it("noms composés et accents", () => {
    expect(racineSlugPage("Jean-François", lieu("Saint-Étienne", "42", true))).toBe(
      "jean-francois-saint-etienne",
    );
    expect(racineSlugPage("Œlise", lieu(null, "2A", false))).toBe("oelise-corse-du-sud");
  });
  it("Grenoble est une ville comme une autre", () => {
    expect(racineSlugPage("Paul", lieu("Grenoble", "38", true))).toBe("paul-grenoble");
  });
  it("département : l'article est retiré", () => {
    expect(racineSlugPage("Marie", lieu(null, "38", false))).toBe("marie-isere");
    expect(racineSlugPage("Léa", lieu(null, "04", false))).toBe("lea-alpes-de-haute-provence");
    expect(racineSlugPage("Paul", lieu(null, "75", false))).toBe("paul-paris");
    expect(racineSlugPage("Lina", lieu(null, "974", false))).toBe("lina-reunion");
  });
  it("sans lieu : le prénom seul ; sans prénom : null", () => {
    expect(racineSlugPage("Zoé", lieu(null, null, false))).toBe("zoe");
    expect(racineSlugPage("", lieu("Lyon", "69", true))).toBeNull();
  });
  it("ville interdite (prix) : repli sur le département", () => {
    expect(racineSlugPage("Marie", lieu("Lyon 100 €", "69", true))).toBe("marie-rhone");
  });
  it("racine tronquée à 100 caractères, sans tiret final", () => {
    const r = racineSlugPage("a".repeat(99) + "bcd", lieu("Lyon", "69", true))!;
    expect(r.length).toBeLessThanOrEqual(100);
    expect(r.endsWith("-")).toBe(false);
    const long = racineSlugPage("a".repeat(99), lieu("Lyon", "69", true))!;
    expect(long).toBe("a".repeat(99));
  });
});

describe("candidatsSlug", () => {
  it("racine, racine-2, racine-3… sans catégorie", () => {
    const c = candidatsSlug("marie-lyon");
    expect(c).toHaveLength(20);
    expect(c[0]).toBe("marie-lyon");
    expect(c[1]).toBe("marie-lyon-2");
    expect(c.some((s) => s.includes("apporteur"))).toBe(false);
  });
  it("base vide : collaborateur", () => {
    expect(candidatsSlug("")[0]).toBe("collaborateur");
  });
});
