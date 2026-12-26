/**
 * Override du `bodyText` de la page Poitiers, rejoué sans base ni réseau. Le texte brut stocké
 * ne se resynchronise pas tout seul avec le corps : sa valeur finale est écrite à la main.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  type Champs,
  type Overrides,
  ambigusNonCouverts,
  empreinte,
  integrerOverrides,
  proposerTraduction,
  resume,
} from "./plan";
import { passagesModifies } from "./rapport";

const lire = <T>(chemin: string): T =>
  JSON.parse(readFileSync(resolve(process.cwd(), chemin), "utf8")) as T;

const POITIERS = "article_translation:c3a5f46b-9624-4701-9e43-cc6512dbce4e";

const overrides = lire<Overrides>("scripts/content-gen/retrait-financement-overrides.json");
const surcharges = overrides[POITIERS]!;
const lot = lire<Record<string, Champs>>(
  "scripts/content-gen/retrait-financement-origines/passage-4-poitiers-corps.json",
)[POITIERS]!;
const texteOrigine = lire<Record<string, Champs>>(
  "scripts/content-gen/retrait-financement-origines/poitiers-body-text.json",
)[POITIERS]!["bodyText"] as string;

const origine: Champs = { ...lot, bodyText: texteOrigine };

const valeur = surcharges["bodyText"]!.valeur as string;

/** Les cinq passages du corps, tels qu'ils s'écrivent dans le texte brut. */
const REMPLACEMENTS: readonly (readonly [string, string])[] = [
  [" ou de financement par alternance, avec", ", avec"],
  [" ou des financements via OPCO ou alternance.", "."],
  [
    "Le financement est possible pour certaines formations certifiantes (OpenClassrooms notamment), mais il ne couvre pas les accompagnements opérationnels sur mesure. ",
    "",
  ],
  ["Abonnement mensuel ou financement alternance", "Abonnement mensuel"],
  [
    ", si vous cherchez une certification reconnue par France Compétences , ou si votre budget est contraint et que vous pouvez mobiliser le dispositif de financement.",
    ", ou si vous cherchez une certification reconnue par France Compétences.",
  ],
];

const nombres = (t: string): string[] => t.match(/\d+(?:[  ]\d{3})*(?:[.,]\d+)?/g) ?? [];

function passer(base: Champs) {
  const p = proposerTraduction({
    id: POITIERS.slice(POITIERS.indexOf(":") + 1),
    locale: "fr",
    title: "",
    excerpt: null,
    body: base["body"] as string,
    bodyJson: null,
    bodyText: base["bodyText"] as string,
    metaTitle: null,
    metaDescription: null,
    ogImageAlt: null,
  });
  return integrerOverrides(p, POITIERS, base, overrides);
}

describe("Poitiers : override du texte brut", () => {
  it("porte l'empreinte de la valeur d'origine", () => {
    expect(empreinte(texteOrigine)).toBe(surcharges["bodyText"]?.origine);
  });

  it("body et bodyText sont écrits, sans ambigu, puis le plan est vide", () => {
    const r = passer(origine);
    expect(r.ignores).toEqual([]);
    const p = r.proposition!;
    expect(p.apres["body"]).toBe(surcharges["body"]!.valeur);
    expect(p.apres["bodyText"]).toBe(surcharges["bodyText"]?.valeur);
    expect(ambigusNonCouverts([p])).toEqual([]);
    const second = passer({ ...origine, ...p.apres });
    const suite = second.proposition ? [second.proposition] : [];
    expect(resume(suite)).toMatchObject({ a_reecrire: 0, ambigus: 0 });
  });

  it("modifie les seuls passages figés", () => {
    const passages = passagesModifies(texteOrigine, valeur).map((p) => [p.retire, p.remplace]);
    expect(passages).toMatchSnapshot();
    expect(passages).toHaveLength(5);
  });

  it("ne diffère de l'origine que par les cinq remplacements", () => {
    let attendu = texteOrigine;
    for (const [retire, remplace] of REMPLACEMENTS) {
      expect(attendu.split(retire)).toHaveLength(2);
      attendu = attendu.replace(retire, () => remplace);
    }
    expect(valeur).toBe(attendu);
  });

  it("garde tous les chiffres et ne nomme plus aucun financement", () => {
    expect(nombres(valeur)).toEqual(nombres(texteOrigine));
    expect(valeur).not.toMatch(/OPCO|alternance|financement/i);
  });

  it("ne crée ni double espace ni espace avant une virgule ou un point", () => {
    const defauts = (t: string): number => t.match(/ {2}| [,.]/g)?.length ?? 0;
    expect(defauts(valeur)).toBeLessThanOrEqual(defauts(texteOrigine));
    expect(valeur).toContain("un modèle d'abonnement mensuel, avec des coûts");
  });
});
