/**
 * Override du `bodyText` de l'article de Grenoble (issue 4990), rejoué sans base ni réseau. Le texte
 * brut stocké ne se resynchronise pas tout seul avec le corps : sa valeur finale est écrite à la main.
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

const GRENOBLE = "article_translation:3c8b1e86-4407-4edd-8718-709e3754127e";

const overrides = lire<Overrides>("scripts/content-gen/retrait-financement-overrides.json");
const surcharges = overrides[GRENOBLE]!;
const lot = lire<Record<string, Champs>>(
  "scripts/content-gen/retrait-financement-origines/lot-26-articles.json",
)[GRENOBLE]!;
const texteOrigine = lire<Record<string, Champs>>(
  "scripts/content-gen/retrait-financement-origines/grenoble-body-text.json",
)[GRENOBLE]!["bodyText"] as string;

const origine: Champs = { ...lot, bodyText: texteOrigine };

const sansBalises = (html: string): string =>
  html
    .replace(/<figure>[\s\S]*?<\/figure>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const nombres = (t: string): string[] => t.match(/\d+(?:[  ]\d{3})*(?:[.,]\d+)?/g) ?? [];

function passer(base: Champs) {
  const p = proposerTraduction({
    id: GRENOBLE.slice(GRENOBLE.indexOf(":") + 1),
    locale: "fr",
    title: "",
    excerpt: null,
    body: base["body"] as string,
    bodyJson: null,
    bodyText: base["bodyText"] as string,
    metaTitle: null,
    metaDescription: base["metaDescription"] as string,
    ogImageAlt: null,
  });
  return integrerOverrides(p, GRENOBLE, base, overrides);
}

describe("Grenoble : override du texte brut", () => {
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

  it("le texte brut final est le corps final sans balises, mot pour mot", () => {
    expect(surcharges["bodyText"]?.valeur).toBe(sansBalises(surcharges["body"]!.valeur as string));
  });

  it("retire exactement trois passages", () => {
    const passages = passagesModifies(texteOrigine, surcharges["bodyText"]?.valeur).map((p) => [
      p.retire,
      p.remplace,
    ]);
    expect(passages).toMatchSnapshot();
    expect(passages).toHaveLength(3);
  });

  it("garde tous les chiffres", () => {
    const valeur = (surcharges["bodyText"]?.valeur ?? "") as string;
    expect(nombres(valeur)).toEqual(nombres(texteOrigine));
  });
});
