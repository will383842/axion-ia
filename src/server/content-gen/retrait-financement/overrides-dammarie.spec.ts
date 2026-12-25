/**
 * Overrides du retrait du financement pour l'article « formation-ia-dammarie-les-lys » : rejoue, sans
 * base ni réseau, ce que fait le script (propositions, puis `integrerOverrides`) à partir des valeurs
 * d'origine des 4 champs surchargés.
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
  "scripts/content-gen/retrait-financement-origines/formation-ia-dammarie-les-lys.json",
);

const TRADUCTION = "article_translation:69d87206-f479-40b5-8cd2-719cf333c79b";
const ARTICLE = "article:e4c77f65-f745-4b2e-ba5e-5f7ea30b1f65";

/** La ligne lue par le script, réduite aux champs d'origine connus (les autres sont vides). */
function proposer(cle: string): Proposition | null {
  const o = origines[cle]!;
  const id = cle.slice(cle.indexOf(":") + 1);
  if (cle === TRADUCTION)
    return proposerTraduction({
      id,
      locale: "fr",
      title: "",
      excerpt: null,
      body: o.body as string,
      bodyJson: null,
      bodyText: null,
      metaTitle: null,
      metaDescription: o.metaDescription as string,
      ogImageAlt: null,
    });
  return proposerArticle({
    id,
    directAnswer: null,
    faqJson: o.faqJson,
    keyTakeaway: o.keyTakeaway as string,
    expertQuoteText: null,
    featuredImageAltFr: null,
    featuredImageAltEn: null,
  });
}

describe("overrides de l'article formation-ia-dammarie-les-lys", () => {
  it("couvre exactement les champs d'origine", () => {
    const champs = (x: Record<string, object>) =>
      Object.entries(x)
        .flatMap(([cle, v]) => Object.keys(v).map((c) => `${cle}.${c}`))
        .sort();
    const propres = Object.fromEntries(
      Object.entries(overrides).filter(([cle]) => cle === ARTICLE || cle === TRADUCTION),
    );
    expect(champs(propres)).toEqual(champs(origines));
    expect(Object.keys(propres).sort()).toEqual([ARTICLE, TRADUCTION].sort());
  });

  it("garde dans le corps final la phrase au chiffre de 14 % des budgets", () => {
    const r = integrerOverrides(proposer(TRADUCTION), TRADUCTION, origines[TRADUCTION]!, overrides);
    expect(r.proposition!.apres.body).toContain("14 % des budgets formation IA sectoriels");
  });

  describe.each([TRADUCTION, ARTICLE])("%s", (cle) => {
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
