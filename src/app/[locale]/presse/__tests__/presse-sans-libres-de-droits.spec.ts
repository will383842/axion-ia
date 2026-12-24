/**
 * Fiche 84 : l'espace presse ne dit plus « libres de droits ». Les images sont en CC BY 4.0, les
 * logos réservés à la presse et à la citation, les photos du fondateur tous droits réservés.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MICRO_VISUELS } from "@/app/[locale]/presse/_v2027/communique-2027";
import { BANQUE, FAQ, LIENS_VISUELS } from "@/app/[locale]/presse/_v2027/contenu-2027";
import { KW_PRESSE_J } from "@/content/keywords/j-presse";
import en from "@/messages/en.json";
import fr from "@/messages/fr.json";

const INTERDIT = /libres?[\s-]+de[\s-]+droits?|royalty[\s-]+free/i;
const FORMULE = "réutilisables sous licence CC BY 4.0, hors logos et images réservées";

const SOURCES = [
  "src/app/[locale]/presse",
  "src/app/api/presse",
  "src/components/sections/PressImageCarousel.tsx",
  "src/components/sections/PressImageBank.tsx",
  "src/content/press.ts",
];

function fichiers(chemin: string): string[] {
  if (!statSync(chemin).isDirectory()) return [chemin];
  return readdirSync(chemin)
    .filter((n) => n !== "__tests__")
    .flatMap((n) => fichiers(join(chemin, n)));
}

describe("espace presse : jamais « libres de droits »", () => {
  it("dans le code des pages, des téléchargements et des composants presse", () => {
    const tous = SOURCES.flatMap((s) => fichiers(join(process.cwd(), s))).filter(
      (f) => /\.tsx?$/.test(f) && !/\.spec\.tsx?$/.test(f),
    );
    expect(tous.length).toBeGreaterThan(15);
    expect(tous.filter((f) => INTERDIT.test(readFileSync(f, "utf8")))).toEqual([]);
  });

  it.each([
    ["fr", fr],
    ["en", en],
  ])("dans les messages %s de la presse", (_l, messages) => {
    const blocs = Object.values(messages as Record<string, unknown>).filter(
      (b) => typeof b === "object" && b !== null && "imageBankTitle" in b,
    );
    expect(blocs.length).toBeGreaterThan(0);
    expect(JSON.stringify(blocs)).not.toMatch(INTERDIT);
  });

  // La requête visée (`keyword`) reprend ce que tapent les gens : seul ce qu'on écrit est jugé.
  it("dans les titres, descriptions et notes de référencement", () => {
    const ecrits = KW_PRESSE_J.map(({ injection, note }) => ({ injection, note }));
    expect(ecrits.length).toBeGreaterThan(5);
    expect(JSON.stringify(ecrits)).not.toMatch(INTERDIT);
  });

  // Relecture : ces textes offraient à la reprise un portrait dont la reproduction demande un accord.
  it("le portrait du fondateur n'est jamais offert à la reprise sans accord", () => {
    const reponse = FAQ.find((f) => f.q.includes("reprendre vos visuels"));
    expect(JSON.stringify(reponse)).toMatch(/sauf les photos du fondateur.*accord écrit préalable/);
    expect(fr.press.kitDescription).toMatch(/tous droits réservés.*accord écrit préalable/);
    expect(en.press.kitDescription).toMatch(/all rights reserved.*prior written consent/);
    expect(JSON.stringify([fr.press, en.press])).not.toMatch(
      /validés pour publication|cleared for publication|prêts à publier|ready-to-publish visuals/,
    );
  });

  it("dit la formule de la galerie", () => {
    expect(MICRO_VISUELS.avant).toContain(FORMULE);
    expect(JSON.stringify(fr)).toContain(`des visuels ${FORMULE}`);
  });

  it("dit partout que les images faites par IA n'annoncent aucune licence", () => {
    const phrase = "Les images faites par IA n’annoncent aucune licence.";
    const reponse = FAQ.find((f) => f.q.includes("reprendre vos visuels"));
    for (const texte of [
      MICRO_VISUELS.avant,
      BANQUE.texte,
      LIENS_VISUELS.find((l) => l.href === "/galerie")?.texte,
      JSON.stringify(reponse),
    ]) {
      expect(texte).toContain(phrase);
    }
    const page = readFileSync("src/app/[locale]/presse/[slug]/page.tsx", "utf8");
    expect(page.split("Les images faites par IA n'annoncent aucune licence.")).toHaveLength(3);
    expect(page.split("AI-made images carry no announced license.")).toHaveLength(3);
  });
});
