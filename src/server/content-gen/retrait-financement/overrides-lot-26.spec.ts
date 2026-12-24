/**
 * Overrides du retrait du financement pour le lot de 26 articles : rejoue, sans base ni réseau, ce que
 * fait le script (propositions, puis `integrerOverrides`) à partir des valeurs d'origine des champs
 * surchargés (46 clés ; les 2 clés de dammarie sont couvertes par `overrides-dammarie.spec.ts`).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  type Champs,
  type Overrides,
  type Proposition,
  ambigusNonCouverts,
  empreinte,
  integrerOverrides,
  proposerArticle,
  proposerTraduction,
  refuserSiAmbigus,
} from "./plan";

const lire = <T>(chemin: string): T =>
  JSON.parse(readFileSync(resolve(process.cwd(), chemin), "utf8")) as T;

const overrides = lire<Overrides>("scripts/content-gen/retrait-financement-overrides.json");
const origines = lire<Record<string, Champs>>(
  "scripts/content-gen/retrait-financement-origines/lot-26-articles.json",
);
const dammarie = lire<Record<string, Champs>>(
  "scripts/content-gen/retrait-financement-origines/formation-ia-dammarie-les-lys.json",
);

const cles = Object.keys(origines);

/** La ligne lue par le script, réduite aux champs d'origine connus (les autres sont vides). */
function proposer(cle: string): Proposition | null {
  const o = origines[cle]!;
  const id = cle.slice(cle.indexOf(":") + 1);
  const texte = (champ: string): string | null => (o[champ] as string | undefined) ?? null;
  if (cle.startsWith("article_translation:"))
    return proposerTraduction({
      id,
      locale: "fr",
      title: texte("title") ?? "",
      excerpt: texte("excerpt"),
      body: texte("body") ?? "",
      bodyJson: o.bodyJson ?? null,
      bodyText: texte("bodyText"),
      metaTitle: texte("metaTitle"),
      metaDescription: texte("metaDescription"),
      ogImageAlt: texte("ogImageAlt"),
    });
  return proposerArticle({
    id,
    directAnswer: texte("directAnswer"),
    faqJson: o.faqJson ?? null,
    keyTakeaway: texte("keyTakeaway"),
    expertQuoteText: texte("expertQuoteText"),
    featuredImageAltFr: texte("featuredImageAltFr"),
    featuredImageAltEn: texte("featuredImageAltEn"),
  });
}

describe("overrides du lot de 26 articles", () => {
  it("couvre exactement les champs d'origine (46 clés, hors dammarie)", () => {
    const champs = (x: Record<string, object>) =>
      Object.entries(x)
        .flatMap(([cle, v]) => Object.keys(v).map((c) => `${cle}.${c}`))
        .sort();
    const lot = Object.fromEntries(Object.entries(overrides).filter(([cle]) => !(cle in dammarie)));
    expect(cles).toHaveLength(46);
    expect(champs(lot)).toEqual(champs(origines));
  });

  describe.each(cles)("%s", (cle) => {
    it("porte l'empreinte de chaque valeur d'origine", () => {
      for (const [champ, o] of Object.entries(overrides[cle]!))
        expect([champ, empreinte(origines[cle]![champ])]).toEqual([champ, o.origine]);
    });

    it("applique tous les champs, sans override ignoré ni ambigu restant", () => {
      const r = integrerOverrides(proposer(cle), cle, origines[cle]!, overrides);
      expect(r.ignores).toEqual([]);
      const p = r.proposition!;
      for (const [champ, o] of Object.entries(overrides[cle]!)) {
        expect(p.surcharges).toContain(champ);
        expect(p.apres[champ]).toStrictEqual(o.valeur);
      }
      expect(ambigusNonCouverts([p])).toEqual([]);
      expect(() => refuserSiAmbigus([p], null)).not.toThrow();
    });
  });
});
