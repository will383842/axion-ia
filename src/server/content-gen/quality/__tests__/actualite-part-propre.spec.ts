/** G2-4 : une actualité qui recopie sa source n'est pas publiée toute seule. */
import { describe, expect, it } from "vitest";

import {
  barriereActualitePartPropre,
  partRecopiee,
  SEUIL_PART_RECOPIEE,
} from "../actualite-part-propre";

const mots = (prefixe: string, n: number) =>
  Array.from({ length: n }, (_, i) => `${prefixe}${i}`).join(" ");

const SOURCE = mots("source", 60);
const COPIE_60 = `<p>${mots("source", 60)}</p><p>${mots("propre", 40)}</p>`;
const ORIGINAL = `<h2>Titre</h2><p>${mots("propre", 100)}</p>`;
const ALLUME = { ACTUALITES_PART_PROPRE_ENABLED: "true" };

describe("part de texte recopiée d'une actualité (6 mots consécutifs)", () => {
  it("mesure la part des suites de 6 mots de l'article présentes dans la source", () => {
    expect(partRecopiee(COPIE_60, SOURCE)).toBeGreaterThan(0.5);
    expect(partRecopiee(ORIGINAL, SOURCE)).toBe(0);
    expect(partRecopiee("", SOURCE)).toBe(0);
    expect(SEUIL_PART_RECOPIEE).toBe(0.3);
  });

  it("texte copié à 60 % : barrière", () => {
    const b = barriereActualitePartPropre({
      contentType: "blog_from_rss",
      bodyHtml: COPIE_60,
      source: SOURCE,
      env: ALLUME,
    });
    expect(b?.code).toBe("part-recopiee");
  });

  it("texte original : aucune barrière", () => {
    expect(
      barriereActualitePartPropre({
        contentType: "blog_from_rss",
        bodyHtml: ORIGINAL,
        source: SOURCE,
        env: ALLUME,
      }),
    ).toBeNull();
  });

  it("interrupteur éteint, autre type ou source absente : aucune barrière", () => {
    const base = { contentType: "blog_from_rss", bodyHtml: COPIE_60, source: SOURCE };
    expect(barriereActualitePartPropre({ ...base, env: {} })).toBeNull();
    expect(
      barriereActualitePartPropre({ ...base, contentType: "blog_article", env: ALLUME }),
    ).toBeNull();
    expect(barriereActualitePartPropre({ ...base, source: undefined, env: ALLUME })).toBeNull();
  });
});

describe("partRecopiee : entités HTML du flux RSS (relecture 381)", () => {
  it("une copie reste une copie quand la source écrit ses accents en entités", () => {
    const article = "<p>L’été dernier, l'équipe a présenté un modèle très économe à Rennes.</p>";
    const source =
      "L&rsquo;&eacute;t&#233; dernier,&nbsp;l&#39;&eacute;quipe a pr&#xE9;sent&eacute; un mod&egrave;le tr&egrave;s &eacute;conome &agrave; Rennes.";
    expect(partRecopiee(article, source)).toBe(1);
  });
});
