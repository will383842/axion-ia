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
  resume,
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
const passage2 = lire<Record<string, Champs>>(
  "scripts/content-gen/retrait-financement-origines/passage-2.json",
);

const passage3 = lire<Record<string, Champs>>(
  "scripts/content-gen/retrait-financement-origines/passage-3-faq.json",
);

const passage4 = lire<Record<string, Champs>>(
  "scripts/content-gen/retrait-financement-origines/passage-4-poitiers-corps.json",
);

/** L'origine du texte brut de Grenoble, surchargé après le lot, a son propre fichier. */
for (const [cle, champs] of Object.entries(
  lire<Record<string, Champs>>(
    "scripts/content-gen/retrait-financement-origines/grenoble-body-text.json",
  ),
))
  origines[cle] = { ...origines[cle], ...champs };

const cles = Object.keys(origines);

/**
 * Retraits par question (Strasbourg, Grenoble) : empreinte relevée à l'essai à blanc, aucune origine
 * versionnée. Liste explicite ; leur forme est figée par `retrait-par-question.spec.ts`.
 */
const SANS_ORIGINE_VERSIONNEE = [
  "article:48f2db78-a202-4839-9e23-60d15b2bf4e0",
  "article:8b68b8bb-e1e7-4d1e-8e18-26b7b3045e43",
];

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
    // Les clés du 2e passage sont couvertes par `overrides-passage-2.spec.ts`, celles du retrait par
    // question par `retrait-par-question.spec.ts`, le corps de Poitiers par `overrides-poitiers-corps.spec.ts`.
    const lot = Object.fromEntries(
      Object.entries(overrides).filter(
        ([cle]) =>
          !(cle in dammarie) &&
          !(cle in passage2) &&
          !(cle in passage3) &&
          !(cle in passage4) &&
          !SANS_ORIGINE_VERSIONNEE.includes(cle),
      ),
    );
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
        if (o.reporte) {
          // Champ reporté : listé à part, rien d'écrit.
          expect(Object.keys(p.reportes ?? {})).toContain(champ);
          expect(p.surcharges).not.toContain(champ);
          expect(p.apres).not.toHaveProperty(champ);
        } else {
          expect(p.surcharges).toContain(champ);
          expect(p.apres[champ]).toStrictEqual(o.valeur);
        }
      }
      expect(ambigusNonCouverts([p])).toEqual([]);
      expect(() => refuserSiAmbigus([p], null)).not.toThrow();
    });
  });

  it("keyTakeaway de grenoble : nouvelle valeur, origine = empreinte de l'ancienne", () => {
    const cle = "article:84c12833-cb60-45bd-8b31-7f89cbbf8b63";
    const ancienne =
      "Former l'ensemble des équipes à l'IA — pas seulement les profils IT — multiplie par 3,5 la valeur économique générée selon le BCG (2024). À Grenoble, Axion-IA construit ces parcours autour de vos cas d'usage réels pour garantir une adoption durable.";
    const nouvelle = ancienne
      .replace("Axion-IA construit ces parcours", "Axion-IA.com construit des parcours")
      .replace("garantir", "favoriser");
    const o = overrides[cle]!["keyTakeaway"]!;
    expect(o.valeur).toBe(nouvelle);
    expect(nouvelle.endsWith("pour favoriser une adoption durable.")).toBe(true);
    expect(o.origine).toBe(empreinte(ancienne));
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

  it("montmorency et grenoble : plus d'ambigu bloquant, et le plan est vide après apply", () => {
    const montmorency = "article_translation:469781c8-026d-4df1-b85f-449548a40a94";
    const grenoble = "article_translation:3c8b1e86-4407-4edd-8718-709e3754127e";
    for (const cle of [montmorency, grenoble]) {
      const premier = integrerOverrides(proposer(cle), cle, origines[cle]!, overrides).proposition!;
      expect(premier.ambigus).toEqual([]);
      const sauve = origines[cle]!;
      origines[cle] = { ...sauve, ...premier.apres };
      const second = integrerOverrides(proposer(cle), cle, origines[cle]!, overrides);
      origines[cle] = sauve;
      const suite = second.proposition ? [second.proposition] : [];
      expect(resume(suite)).toMatchObject({ a_reecrire: 0, ambigus: 0 });
    }
    // Le corps de grenoble, reporté au 1er passage, est réécrit au 2e.
    const g = integrerOverrides(proposer(grenoble), grenoble, origines[grenoble]!, overrides);
    expect(g.proposition!.reportes).toBeUndefined();
    expect(g.proposition!.apres["body"]).toBe(overrides[grenoble]!["body"]!.valeur);
    const m = integrerOverrides(
      proposer(montmorency),
      montmorency,
      origines[montmorency]!,
      overrides,
    ).proposition!;
    expect(m.apres["bodyText"]).toBe(overrides[montmorency]!["bodyText"]!.valeur);
    expect(m.apres["bodyText"]).toHaveLength(12221);
    expect(empreinte(m.apres["bodyText"])).toBe(
      "67fd51b4cb8417f7a76407182a4935438540dac9603fe08c9c009ac5ad944866",
    );
  });
});
