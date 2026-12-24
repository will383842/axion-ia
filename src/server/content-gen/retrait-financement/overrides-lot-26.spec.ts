/**
 * Overrides du retrait du financement pour le lot de 26 articles : rejoue, sans base ni réseau, ce que
 * fait le script (propositions, puis `integrerOverrides`) à partir des valeurs d'origine des champs
 * surchargés (40 clés ; les 2 clés de dammarie sont couvertes par `overrides-dammarie.spec.ts`).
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
  empreintePlan,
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
  it("couvre exactement les champs d'origine (40 clés, hors dammarie)", () => {
    const champs = (x: Record<string, object>) =>
      Object.entries(x)
        .flatMap(([cle, v]) => Object.keys(v).map((c) => `${cle}.${c}`))
        .sort();
    const lot = Object.fromEntries(Object.entries(overrides).filter(([cle]) => !(cle in dammarie)));
    expect(cles).toHaveLength(40);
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

  it("les champs à termes gardés : apply simulé, puis plan vide pour eux", () => {
    const avecTermes = cles.filter((cle) =>
      Object.values(overrides[cle]!).some((o) => o.termesGardes),
    );
    const champs = avecTermes.flatMap((cle) =>
      Object.entries(overrides[cle]!)
        .filter(([, o]) => o.termesGardes)
        .map(([champ]) => `${cle}.${champ}`),
    );
    expect(champs).toHaveLength(6);
    for (const cle of avecTermes) {
      const premier = integrerOverrides(proposer(cle), cle, origines[cle]!, overrides);
      const base = { ...origines[cle]!, ...premier.proposition!.apres };
      const sauve = origines[cle]!;
      origines[cle] = base;
      const second = integrerOverrides(proposer(cle), cle, base, overrides);
      origines[cle] = sauve;
      for (const [champ, o] of Object.entries(overrides[cle]!)) {
        if (!o.termesGardes) continue;
        expect(second.ignores.filter((i) => i.startsWith(`${cle}.${champ} `))).toEqual([]);
        expect(
          ambigusNonCouverts(second.proposition ? [second.proposition] : []).filter(
            (a) => a.champ === champ,
          ),
        ).toEqual([]);
        expect(second.proposition?.apres[champ]).toBeUndefined();
      }
      expect(empreintePlan([premier.proposition!])).not.toBe(
        empreinte([[cle, premier.proposition!.apres]]),
      );
    }
  });
});
