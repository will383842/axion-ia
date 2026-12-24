import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  FAMILLE_DES_IMAGES_2027,
  FAMILLE_DES_IMAGES_BANQUE_2026_12,
  THEME_DES_IMAGES,
  THEMES,
  groupeDeProximite,
} from "@/content/galerie/classement";

const RACINE = process.cwd();
const LOTS = [
  "banque-2026-12",
  "banque-services-2026-12",
  "banque-transfo-2026-12",
  "banque-archi-2026-12",
];
const lire = (dossier: string): { slug: string; module: string }[] =>
  JSON.parse(readFileSync(join(RACINE, "docs/image-bank", dossier, "fiches.json"), "utf8"));
const fiches = LOTS.flatMap(lire);

describe("classement des fiches des 4 lots de décembre 2026", () => {
  it("les 4 lots comptent 68 fiches", () => {
    expect(fiches).toHaveLength(68);
  });

  it("toute fiche des 4 lots est classée (famille ou thème)", () => {
    for (const f of fiches) expect(groupeDeProximite(f.slug), f.slug).not.toBeNull();
  });

  it("les 9 fiches « mise en place » ont un thème de tâche déclaré", () => {
    const taches = new Set(
      THEMES.filter((t) => t.module === "implementations").map((t) => t.theme),
    );
    const impl = fiches.filter((f) => f.module === "implementations");
    expect(impl).toHaveLength(9);
    for (const f of impl) expect(taches.has(THEME_DES_IMAGES[f.slug] ?? ""), f.slug).toBe(true);
  });

  it("les autres fiches des lots 2026-12 ont une rubrique existante, sans nouvelle vue", () => {
    const cles = new Set(THEMES.map((t) => t.cle));
    const reste = [...lire(LOTS[0]!), ...lire(LOTS[1]!)].filter(
      (f) => f.module !== "implementations",
    );
    expect(Object.keys(FAMILLE_DES_IMAGES_BANQUE_2026_12).sort()).toEqual(
      reste.map((f) => f.slug).sort(),
    );
    for (const [slug, cle] of Object.entries(FAMILLE_DES_IMAGES_BANQUE_2026_12)) {
      expect(cles.has(cle), `${slug} → ${cle}`).toBe(true);
      expect(FAMILLE_DES_IMAGES_2027[slug], slug).toBeUndefined();
      expect(THEME_DES_IMAGES[slug], slug).toBeUndefined();
    }
  });
});
