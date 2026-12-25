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
    const deux = empreintePlan([{ ...p, termesGardes: { body: ["Ce dispositif", "autre"] } }]);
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

  const sansIgnore = (r: ReturnType<typeof jouer>, raison: string) => {
    expect(r.ignores.join("\n")).toContain(raison);
    expect(r.proposition?.apres.body).toBeUndefined();
  };

  it.each([
    "Ce dispositif permet de réduire le coût de la formation.",
    "Ce dispositif permet de couvrir vos frais.",
    "Ce dispositif d'aide reste ouvert.",
  ])("un terme gardé ne lève pas le motif qui le chevauche : %s", (phrase) => {
    sansIgnore(
      jouer(overrides(["Ce dispositif"], `<p>${phrase}</p>`)),
      "absent(s) de termesGardes",
    );
  });

  it.each([
    ["absent de la valeur", ["cofinancements"], "<p>Bonjour.</p>"],
    ["qui ne correspond à aucun refus", ["Ce dispositif", "terme absent"], VALEUR],
    ["présent mais non refusé", ["Ce dispositif", "mesure"], VALEUR],
  ])("refuse un terme listé %s", (_nom, termes, valeur) => {
    sansIgnore(jouer(overrides(termes, valeur)), "que la porte 2 ne refuse pas dans la valeur");
  });

  it.each([
    ["terme vide", ["Ce dispositif", ""]],
    ["terme blanc", ["Ce dispositif", "  "]],
    ["chaîne au lieu d'un tableau", "Ce dispositif"],
    ["terme qui n'est pas une chaîne", ["Ce dispositif", 3]],
    ["null", null],
  ])("refuse proprement : %s", (_nom, termes) => {
    const o = overrides(["Ce dispositif"]);
    o[CLE]!.body!.termesGardes = termes as unknown as string[];
    sansIgnore(jouer(o), "termesGardes doit lister au moins un terme");
  });

  it.each([
    [
      "aucun motif ne chevauche",
      "L'",
      "option permet, dans nos ateliers internes de long terme, de réduire le coût",
      [],
    ],
    [
      "un motif chevauche",
      "Ce ",
      "dispositif permet, dans nos ateliers internes de long terme, de réduire le coût",
      ["Ce dispositif"],
    ],
  ])(
    "un terme de plus de 60 caractères se compare en entier (%s)",
    (_nom, debut, terme, autres) => {
      expect(terme.length).toBeGreaterThan(60);
      const valeur = `<p>${debut}${terme}.</p>`;
      const origine = `<p>${debut}${terme}. Les formations sont finançables par le CPF.</p>`;
      const essai = (long: string) => jouer(overrides([...autres, long], valeur, origine), origine);
      sansIgnore(essai(terme.slice(0, 60)), "absent(s) de termesGardes");
      expect(essai(terme).ignores).toEqual([]);
    },
  );

  it("état déjà appliqué : un texte modifié depuis en base reste signalé", () => {
    const base = `${VALEUR}<p>Les formations sont finançables par le CPF.</p>`;
    const r = jouer(overrides(["Ce dispositif"]), base);
    expect(r.ignores.join("\n")).toContain("l'empreinte de l'original ne correspond plus");
  });

  it("un bodyText qui cite un mot du lexique dur n'est pas écrit", () => {
    const texte =
      "Ce dispositif de mesure reste interne. Les formations sont finançables par le CPF. Votre OPCO vous aide.";
    const p = jouer(overrides(["Ce dispositif"]), ORIGINE, texte).proposition!;
    expect(p.apres.bodyText).toBeUndefined();
    expect(p.ambigus.join("\n")).toContain("bodyText à vérifier : mot du lexique dur");
  });

  it("refuse un mot du lexique dur présent dans la seule valeur brute (lien)", () => {
    const valeur =
      '<p>Ce <a href="https://exemple.fr/cpf">dispositif</a> de mesure reste interne.</p>';
    sansIgnore(jouer(overrides(["Ce dispositif"], valeur)), "mot du lexique dur");
  });

  it("refuse si le texte a été retouché depuis l'empreinte d'origine", () => {
    const retouche = ORIGINE.replace("reste interne", "reste très interne");
    sansIgnore(
      jouer(overrides(["Ce dispositif"]), retouche),
      "l'empreinte de l'original ne correspond plus",
    );
  });

  it("refuse des mots perdus non déclarés", () => {
    const o = overrides(["Ce dispositif"]);
    o[CLE]!.body!.pertesAcceptees = [];
    sansIgnore(jouer(o), "absents de pertesAcceptees");
  });

  it("« en charge + frais » : chaque partie est comptée contre l'original", () => {
    const phrase = "Le poste en charge des frais reste interne.";
    const origine = `<p>${phrase} Les formations sont finançables par le CPF.</p>`;
    const valeur = `<p>${phrase} La personne en charge des frais reste là.</p>`;
    sansIgnore(
      jouer(overrides(["en charge + frais"], valeur, origine), origine),
      "plus fréquent(s) que dans l'original",
    );
  });

  it("lit aussi le champ entier, pas seulement phrase à phrase", () => {
    const valeur = "<p>Ce dispositif de mesure reste interne. Finance : reporting.</p>";
    sansIgnore(jouer(overrides(["Ce dispositif"], valeur)), "absent(s) de termesGardes (Finance)");
  });

  it("état déjà appliqué : les termes gardés restent au rapport", () => {
    const p = jouer(overrides(["Ce dispositif"]), VALEUR).proposition;
    expect(p?.termesGardes).toEqual({ body: ["Ce dispositif"] });
  });
});
