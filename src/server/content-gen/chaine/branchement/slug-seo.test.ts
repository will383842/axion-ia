import { describe, expect, it } from "vitest";
import { slugify } from "@/lib/slug";
import { slugSeo } from "./slug-seo";

describe("slugSeo", () => {
  it("retire les mots vides et garde l'ordre", () => {
    expect(slugSeo("automatiser les notes de frais")).toBe("automatiser-notes-frais");
    expect(slugSeo("former l'équipe et les managers")).toBe("former-equipe-managers");
  });

  it("minuscules sans accents", () => {
    expect(slugSeo("Réduire les Délais d'Été")).toBe("reduire-delais-ete");
  });

  it("ne coupe jamais un mot et reste sous 60 caractères", () => {
    const motCle =
      "automatisation comptabilite fournisseurs facturation electronique obligations calendrier";
    const r = slugSeo(motCle);
    expect(r.length).toBeLessThanOrEqual(60);
    expect(r).toBe("automatisation-comptabilite-fournisseurs-facturation");
    for (const mot of r.split("-")) expect(motCle.split(" ")).toContain(mot);
    const court = slugSeo("alpha beta gamma", 10);
    expect(court).toBe("alpha-beta");
  });

  it("repli sur slugify si rien ne reste", () => {
    expect(slugSeo("le la les")).toBe(slugify("le la les", { maxLen: 60 }));
    expect(slugSeo("le la les")).not.toBe("");
  });
});

describe("slugSeo : jamais de slug vide", () => {
  it.each(["", "   ", "!!!", "?..."])("mot-clé %j → repli non vide", (motCle) => {
    const r = slugSeo(motCle);
    expect(r).not.toBe("");
    expect(r).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  });
});
