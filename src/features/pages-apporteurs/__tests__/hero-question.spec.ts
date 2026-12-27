import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { entreeParSlug } from "../registre";
import { DESSINS_QUESTION, HeroQuestion } from "../illustrations/HeroQuestion";

const RACINE = process.cwd();
const DOSSIER = join(RACINE, "src/features/pages-apporteurs/contenus");
const css = readFileSync(join(RACINE, "public/refonte/pages/pages-apporteurs-b1.css"), "utf8");
const pages = readdirSync(DOSSIER)
  .filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(readFileSync(join(DOSSIER, f), "utf8")))
  .filter((p) => entreeParSlug(p.slug)?.famille === "question");

describe("dessins des pages « question »", () => {
  it.each(DESSINS_QUESTION)(
    "« %s » : aucun texte, aucune couleur en dur, classes connues",
    (nom) => {
      const html = renderToStaticMarkup(createElement(HeroQuestion, { nom }));
      expect(html).toContain(`data-dessin="${nom}"`);
      expect(html).not.toMatch(/<text|#[0-9a-f]{3,6}|NaN|undefined/i);
      for (const [, classe] of html.matchAll(/(aa-b1-q-[a-z]+(?:--[a-z]+)?)/g)) {
        expect(css).toContain(`.${classe} {`);
      }
    },
  );

  it("aucun dessin ne revient plus de deux fois d'une page à l'autre", () => {
    expect(pages.length).toBeGreaterThan(10);
    const vus = new Map<string, number>();
    for (const p of pages) {
      expect(DESSINS_QUESTION).toContain(p.illustration.nom);
      vus.set(p.illustration.nom, (vus.get(p.illustration.nom) ?? 0) + 1);
    }
    expect([...vus].filter(([, n]) => n > 2)).toEqual([]);
  });
});
