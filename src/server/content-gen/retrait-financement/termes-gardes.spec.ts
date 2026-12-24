/**
 * `termesGardes` : une valeur RÉÉCRITE par override garde des termes non financiers que la porte 2 refuse.
 */
import { describe, expect, it } from "vitest";
import {
  type LigneTraduction,
  type Overrides,
  ambigusNonCouverts,
  empreinte,
  empreintePlan,
  integrerOverrides,
  proposerTraduction,
  resume,
  sectionTermesGardes,
} from "./plan";

const CLE = "article_translation:x";
const ORIGINE =
  "<p>Ce dispositif de mesure reste interne. Les formations sont finançables par le CPF.</p>";
const VALEUR = "<p>Ce dispositif de mesure reste interne.</p>";
const PERTES = ["formations", "sont", "finançables", "par", "le", "cpf", "les"];

const ligne = (body: string, bodyText: string | null = null): LigneTraduction => ({
  id: "x",
  locale: "fr",
  title: "",
  excerpt: null,
  body,
  bodyJson: null,
  bodyText,
  metaTitle: null,
  metaDescription: null,
  ogImageAlt: null,
});

const overrides = (
  termesGardes: string[] | undefined,
  valeur = VALEUR,
  origine = ORIGINE,
): Overrides => ({
  [CLE]: {
    body: {
      origine: empreinte(origine),
      valeur,
      pertesAcceptees: PERTES,
      ...(termesGardes ? { termesGardes } : {}),
    },
  },
});

function jouer(o: Overrides, body = ORIGINE, bodyText: string | null = null) {
  const l = ligne(body, bodyText);
  return integrerOverrides(proposerTraduction(l), CLE, { ...l }, o);
}

describe("termesGardes", () => {
  it("sans le champ, la porte 2 refuse toujours et le PLAN_SHA est celui d'avant", () => {
    const r = jouer(overrides(undefined));
    expect(r.ignores[0]).toContain("interdit public « Ce dispositif »");
    const propre = "<p>La mesure reste interne.</p>";
    const s = jouer(overrides(undefined, propre));
    const p = s.proposition!;
    expect(p.apres.body).toBe(propre);
    expect(p).not.toHaveProperty("termesGardes");
    expect(empreintePlan([p])).toBe(empreinte([[CLE, p.apres]]));
  });

  it("accepte la valeur avec le bon terme, et l'affiche", () => {
    const r = jouer(overrides(["Ce dispositif"]));
    expect(r.ignores).toEqual([]);
    const p = r.proposition!;
    expect(p.apres.body).toBe(VALEUR);
    expect(ambigusNonCouverts([p])).toEqual([]);
    expect(sectionTermesGardes([p]).join("\n")).toContain("body : termes gardés : Ce dispositif");
    expect(sectionTermesGardes([])).toEqual([]);
  });

  it("entre dans le PLAN_SHA : ajout, retrait ou modification d'un terme", () => {
    const p = jouer(overrides(["Ce dispositif"])).proposition!;
    const sans = empreinte([[CLE, p.apres]]);
    const un = empreintePlan([p]);
    const deux = empreintePlan([jouer(overrides(["Ce dispositif", "autre"])).proposition!]);
    expect(new Set([sans, un, deux]).size).toBe(3);
  });

  it.each([
    ["terme refusé non listé", ["autre"], VALEUR, "absent(s) de termesGardes (Ce dispositif)"],
    ["liste vide", [], VALEUR, "au moins un terme"],
    ...["OPCO", "CPF", "France Travail", "plan de développement des compétences"].map(
      (mot): [string, string[], string, string] => [
        `lexique dur ${mot} dans la valeur`,
        ["Ce dispositif", mot],
        `<p>Ce dispositif de mesure cite ${mot}.</p>`,
        "lexique dur",
      ],
    ),
    ["lexique dur dans la liste seule", ["Ce dispositif", "CPF"], VALEUR, "lexique dur"],
    [
      "terme plus fréquent que dans l'original",
      ["Ce dispositif"],
      "<p>Ce dispositif de mesure reste interne. Ce dispositif sert.</p>",
      "plus fréquent",
    ],
    [
      "moteur qui vise encore une phrase",
      ["Ce dispositif", "prise en charge"],
      "<p>Ce dispositif de mesure reste interne. Nous montons votre dossier de prise en charge de la formation.</p>",
      "le moteur vise encore",
    ],
  ])("refuse : %s", (_nom, termes, valeur, raison) => {
    const r = jouer(overrides(termes, valeur));
    expect(r.ignores.join("\n")).toContain(raison);
    expect(r.proposition?.apres.body).not.toBe(valeur);
  });

  it("refuse admis et termesGardes ensemble", () => {
    const o = overrides(["Ce dispositif"]);
    o[CLE]!.body!.admis = ["Ce dispositif"];
    expect(jouer(o).ignores[0]).toContain("s'excluent");
  });

  it("état déjà appliqué : dry-run, apply simulé, dry-run → plan vide (bodyText compris)", () => {
    const o = overrides(["Ce dispositif"]);
    const texte =
      "Ce dispositif de mesure reste interne. Les formations sont finançables par le CPF.";
    const avant = jouer(o, ORIGINE, texte);
    expect(avant.ignores).toEqual([]);
    const { body, bodyText } = avant.proposition!.apres as { body: string; bodyText: string };
    const apres = jouer(o, body, bodyText);
    expect(apres.ignores).toEqual([]);
    const p = apres.proposition!;
    expect(p.apres).toEqual({});
    expect(ambigusNonCouverts([p])).toEqual([]);
    expect(resume([p])).toMatchObject({ a_reecrire: 0, ambigus: 0 });
  });

  it("état déjà appliqué : une valeur en base qui ne tient pas les conditions reste signalée", () => {
    const r = jouer(overrides(["autre"]), VALEUR);
    expect(r.ignores[0]).toContain("absent(s) de termesGardes");
    expect(ambigusNonCouverts([r.proposition!])).not.toEqual([]);
  });
});
