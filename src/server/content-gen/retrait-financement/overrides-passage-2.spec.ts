/**
 * Overrides du 2e passage (issue 4990), rejoués sans base ni réseau. Groupe A et groupe B se lancent
 * séparément par `--only`.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { etatDesEtiquettes, type ListeEtiquettes } from "./etiquettes";
import liste from "./etiquettes.json";
import { gardeOnly } from "./options";
import { passagesModifies } from "./rapport";
import {
  type Champs,
  type Overrides,
  type Proposition,
  ambigusNonCouverts,
  empreinte,
  integrerOverrides,
  proposerArticle,
  proposerTraduction,
  reporterDansTexteBrut,
  resume,
} from "./plan";
import { htmlVersTexte } from "./regles";

const lire = <T>(chemin: string): T =>
  JSON.parse(readFileSync(resolve(process.cwd(), chemin), "utf8")) as T;

const overrides = lire<Overrides>("scripts/content-gen/retrait-financement-overrides.json");
const origines = lire<Record<string, Champs>>(
  "scripts/content-gen/retrait-financement-origines/passage-2.json",
);
const lot = lire<Record<string, Champs>>(
  "scripts/content-gen/retrait-financement-origines/lot-26-articles.json",
);

const VENISSIEUX = "article_translation:87096cc0-ae92-48bd-8cd9-8725f9f3dae2";
const SEVRAN = "article_translation:f4129072-4119-46b6-b93e-81b73942d97f";
const SAINT_DENIS = "article_translation:6c7fe662-6b78-499c-8077-e24c298b6e55";
const AJACCIO = "article_translation:a597865b-4afe-49de-a33c-8eb14c00c158";
const AJACCIO_ARTICLE = "article:720266b0-c47c-4da6-a1aa-822ccb50591e";
const GRENOBLE = "article_translation:3c8b1e86-4407-4edd-8718-709e3754127e";

const GROUPE_A = [VENISSIEUX, SEVRAN, SAINT_DENIS, AJACCIO, AJACCIO_ARTICLE];
/** Le corps de Grenoble garde sa valeur d'origine dans le fichier du 1er lot (il y était reporté). */
const origine = (cle: string): Champs =>
  cle === GRENOBLE ? { body: lot[GRENOBLE]!["body"] } : origines[cle]!;
const surcharges = (cle: string): Overrides =>
  cle === GRENOBLE ? { [cle]: { body: overrides[cle]!["body"]! } } : { [cle]: overrides[cle]! };

function proposer(cle: string, o: Champs): Proposition | null {
  const id = cle.slice(cle.indexOf(":") + 1);
  const texte = (champ: string): string | null => (o[champ] as string | undefined) ?? null;
  if (cle.startsWith("article_translation:"))
    return proposerTraduction({
      id,
      locale: "fr",
      title: "",
      excerpt: null,
      body: texte("body") ?? "",
      bodyJson: null,
      bodyText: null,
      metaTitle: null,
      metaDescription: texte("metaDescription"),
      ogImageAlt: null,
    });
  return proposerArticle({
    id,
    directAnswer: texte("directAnswer"),
    faqJson: o["faqJson"] ?? null,
    keyTakeaway: texte("keyTakeaway"),
    expertQuoteText: null,
    featuredImageAltFr: null,
    featuredImageAltEn: null,
  });
}

const appliquer = (cle: string) =>
  integrerOverrides(proposer(cle, origine(cle)), cle, origine(cle), surcharges(cle));

const corps = (cle: string): string => overrides[cle]!["body"]!.valeur as string;
const titres = (cle: string): string[] =>
  [...corps(cle).matchAll(/<h2>(.*?)<\/h2>/g)].map((m) => htmlVersTexte(m[1]!).trim());

describe("overrides du 2e passage", () => {
  it("le fichier d'origines couvre le groupe A, et rien d'autre", () => {
    expect(Object.keys(origines).sort()).toEqual([...GROUPE_A].sort());
    for (const cle of GROUPE_A)
      expect(Object.keys(overrides[cle]!).sort()).toEqual(Object.keys(origines[cle]!).sort());
  });

  describe.each([...GROUPE_A, GRENOBLE])("%s", (cle) => {
    it("porte l'empreinte de chaque valeur d'origine", () => {
      for (const [champ, o] of Object.entries(surcharges(cle)[cle]!))
        expect([champ, empreinte(origine(cle)[champ])]).toEqual([champ, o.origine]);
    });

    it("applique tous les champs, puis le plan est vide", () => {
      const r = appliquer(cle);
      expect(r.ignores).toEqual([]);
      const p = r.proposition!;
      for (const [champ, o] of Object.entries(surcharges(cle)[cle]!))
        expect(p.apres[champ]).toStrictEqual(o.valeur);
      expect(ambigusNonCouverts([p])).toEqual([]);
      const base = { ...origine(cle), ...p.apres };
      const second = integrerOverrides(proposer(cle, base), cle, base, surcharges(cle));
      const suite = second.proposition ? [second.proposition] : [];
      expect(resume(suite)).toMatchObject({ a_reecrire: 0, ambigus: 0 });
    });
  });

  it("le texte brut suit chaque corps, au caractère près", () => {
    const enBrut = (html: string): string =>
      html
        .replace(/<figure>[\s\S]*?<\/figure>/g, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    for (const cle of [VENISSIEUX, SEVRAN, SAINT_DENIS, AJACCIO, GRENOBLE]) {
      const avant = origine(cle)["body"] as string;
      const obtenu = reporterDansTexteBrut(enBrut(avant), avant, corps(cle));
      expect([cle, obtenu?.replace(/\s+/g, " ").trim()]).toEqual([cle, enBrut(corps(cle))]);
    }
  });

  it.each([...GROUPE_A, GRENOBLE])("%s : liste exacte des passages retirés par champ", (cle) => {
    const passages = Object.fromEntries(
      Object.entries(surcharges(cle)[cle]!).map(([champ, o]) => [
        champ,
        passagesModifies(origine(cle)[champ], o.valeur).map((p) => [p.retire, p.remplace]),
      ]),
    );
    expect(passages).toMatchSnapshot();
  });

  it("Vénissieux, Sevran, Saint-Denis : les passages de l'issue sont partis", () => {
    expect(corps(VENISSIEUX)).not.toMatch(/Options de financement|OPCO|francetravail/);
    expect(corps(VENISSIEUX)).toContain("règlement DORA pour le secteur financier");
    expect(corps(SEVRAN)).not.toMatch(/OPCO|Plan de développement|callout-label">Note/i);
    expect(corps(SEVRAN).match(/plan de montée en compétences/gi)).toHaveLength(3);
    expect(corps(SAINT_DENIS)).not.toMatch(/OPCO|financement|CCI|Certification qualité/i);
  });

  it("Ajaccio : étape 4 retirée, suivantes renumérotées, six étapes, 11 questions", () => {
    const etapes = titres(AJACCIO).filter((t) => t.startsWith("Étape"));
    expect(etapes.map((t) => t.match(/^Étape (\d+)/)?.[1])).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(etapes[5]).toContain("Étape 6 — Faire appel");
    expect(corps(AJACCIO)).not.toMatch(/OPCO|financement|finançable|Étape 7/i);
    const a = overrides[AJACCIO_ARTICLE]!;
    expect(a["keyTakeaway"]!.valeur).toContain("six étapes");
    expect(a["faqJson"]!.valeur).toHaveLength(11);
    expect(JSON.stringify(a["faqJson"]!.valeur)).not.toMatch(/OPCO|CPF|financement/);
  });

  it("Grenoble (groupe B) : le chapitre de financement est parti, la durée reste", () => {
    expect(corps(GRENOBLE)).not.toMatch(/OPCO|Comment financer|financements?\b|finançables/i);
    expect(corps(GRENOBLE)).toContain("Baromètre Formation Professionnelle 2024");
  });

  it("les identifiants du groupe A n'entraînent rien du groupe B", () => {
    const only = new Set(GROUPE_A.map((c) => c.slice(c.indexOf(":") + 1)));
    const garde = gardeOnly(only);
    expect(garde(GRENOBLE.slice(GRENOBLE.indexOf(":") + 1))).toBe(false);
    const grenoble = {
      id: "84c12833-cb60-45bd-8b31-7f89cbbf8b63",
      translations: [
        {
          id: GRENOBLE.slice(GRENOBLE.indexOf(":") + 1),
          locale: "fr" as const,
          slug: "formation-intelligence-artificielle-entreprise-grenoble",
        },
      ],
      etiquettes: [{ id: "t", nom: "financement formation IA" }],
    };
    const etats = (o: Set<string>) =>
      etatDesEtiquettes(liste as ListeEtiquettes, [grenoble], ["financement formation IA"], o);
    expect(etats(only)).toEqual([]);
    expect(etats(new Set([grenoble.translations[0]!.id])).map((e) => e.etat)).toEqual([
      "a-detacher",
    ]);
  });
});
