import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ficheDepuisWilliams } from "@/lib/equipe/adaptateurs";
import { PHOTO_FONDATEUR_PAR_DEFAUT } from "@/lib/equipe/photo-fondateur";
import { PORTRAIT_PAR_DEFAUT_SRC } from "@/lib/equipe/photo-fondateur-banque";
import { WILLIAMS_PHOTO, buildPersonWilliamsJsonLd } from "@/lib/seo/williams-person";
import { FONDATEUR_V8 } from "@/content/equipe/fondateur-v8";

const RACINE = process.cwd();

describe("portrait du fondateur : une seule adresse", () => {
  it("le fichier existe dans public/", () => {
    expect(existsSync(join(RACINE, "public", WILLIAMS_PHOTO))).toBe(true);
  });
  it("la fiche (page et plan des images), le JSON-LD et la mini-fiche utilisent la même adresse", () => {
    expect(ficheDepuisWilliams().fiche.photo?.src).toBe(WILLIAMS_PHOTO);
    expect(PHOTO_FONDATEUR_PAR_DEFAUT.src800).toBe(WILLIAMS_PHOTO);
    expect(PORTRAIT_PAR_DEFAUT_SRC).toBe(WILLIAMS_PHOTO);
    const json = JSON.stringify(buildPersonWilliamsJsonLd("fr"));
    expect(json).toContain(WILLIAMS_PHOTO);
    expect(json).not.toContain("home-founder-william");
  });
  it("la meta description tient sur une phrase complète sous 155 caractères", () => {
    const d = FONDATEUR_V8.metaDescription;
    expect(d.length).toBeLessThan(155);
    expect(d.endsWith(".")).toBe(true);
    expect(d).toContain("Axion-IA.com");
  });
  it("le premier pas de la FAQ est la Journée IA", () => {
    const src = readFileSync(join(RACINE, "src/content/equipe/fondateur-v8.ts"), "utf8");
    expect(src).toContain("Par une Journée IA");
    expect(src).not.toContain("Par un Diagnostic IA");
  });
});
