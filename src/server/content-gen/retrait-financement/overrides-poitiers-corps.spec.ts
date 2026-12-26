/**
 * Override du corps de la page Poitiers : cinq passages sur le financement, rejoués sans base ni réseau.
 */
import { createHash } from "node:crypto";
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
const surcharge = overrides[POITIERS]!["body"]!;
const origine = lire<Record<string, Champs>>(
  "scripts/content-gen/retrait-financement-origines/passage-4-poitiers-corps.json",
)[POITIERS]!;
const avant = origine["body"] as string;
const apres = surcharge.valeur as string;

const nombres = (t: string): string[] => t.match(/\d+(?:[  ]\d{3})*(?:[.,]\d+)?/g) ?? [];
const liens = (t: string): string[] => t.match(/\b(?:href|src)="[^"]*"/g) ?? [];
const prix = (t: string): string[] => t.match(/\{\{price:[^}]*\}\}/g) ?? [];
const ouvrantes = (t: string, b: string): number =>
  t.match(new RegExp(`<${b}(?=[\\s>])`, "g"))?.length ?? 0;
const fermantes = (t: string, b: string): number => t.split(`</${b}>`).length - 1;

function passer(base: Champs) {
  const p = proposerTraduction({
    id: POITIERS.slice(POITIERS.indexOf(":") + 1),
    locale: "fr",
    title: "",
    excerpt: null,
    body: base["body"] as string,
    bodyJson: null,
    bodyText: null,
    metaTitle: null,
    metaDescription: null,
    ogImageAlt: null,
  });
  // Le texte brut a son propre fichier : `overrides-poitiers-body-text.spec.ts`.
  return integrerOverrides(p, POITIERS, base, { [POITIERS]: { body: surcharge } });
}

describe("Poitiers : override du corps", () => {
  it("porte l'empreinte de la valeur d'origine", () => {
    expect(empreinte(avant)).toBe(surcharge.origine);
  });

  it("fige la valeur écrite", () => {
    expect(apres).toHaveLength(17805);
    expect(createHash("sha256").update(JSON.stringify(apres)).digest("hex")).toBe(
      "807a31e24aed702521672e8c41a726f9abb2ea457d774750c13511c58225fee8",
    );
  });

  it("le corps est écrit, sans ignoré ni ambigu, puis le plan est vide", () => {
    const r = passer(origine);
    expect(r.ignores).toEqual([]);
    const p = r.proposition!;
    expect(p.apres["body"]).toBe(apres);
    expect(p.pertes?.["body"]).toEqual(surcharge.pertesAcceptees);
    expect(ambigusNonCouverts([p])).toEqual([]);
    const second = passer({ ...origine, ...p.apres });
    expect(second.ignores).toEqual([]);
    const suite = second.proposition ? [second.proposition] : [];
    expect(resume(suite)).toMatchObject({ a_reecrire: 0, ambigus: 0 });
  });

  it("modifie les seuls passages figés", () => {
    const passages = passagesModifies(avant, apres).map((p) => [p.retire, p.remplace]);
    expect(passages).toMatchSnapshot();
  });

  it("garde les nombres, les liens et les étiquettes de prix, dans le même ordre", () => {
    expect(nombres(apres)).toEqual(nombres(avant));
    expect(liens(apres)).toEqual(liens(avant));
    expect(prix(avant).length).toBeGreaterThan(0);
    expect(prix(apres)).toEqual(prix(avant));
  });

  it("ne nomme plus aucun financement", () => {
    expect(apres).not.toMatch(/OPCO|alternance|dispositif de financement|financement/i);
  });

  it("ne laisse aucun bloc vide et garde le même nombre de balises", () => {
    expect(apres).not.toMatch(/<(p|td|aside)\b[^>]*>(?:\s|&nbsp;|<br\s*\/?>)*<\/\1>/i);
    for (const b of ["p", "td", "tr", "aside", "h2", "h3"]) {
      expect([b, ouvrantes(apres, b)]).toEqual([b, ouvrantes(avant, b)]);
      expect([b, fermantes(apres, b)]).toEqual([b, fermantes(avant, b)]);
    }
  });
});
