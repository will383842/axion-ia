/**
 * Retrait par question exacte (`retirerQuestions`) et question gardée (`questionsGardees`), issue 4990.
 * Sans base ni réseau. Poitiers est rejoué sur son origine réelle ; Strasbourg et Grenoble, dont
 * l'empreinte n'est connue que de l'essai à blanc, sur des données d'essai.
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
  resume,
} from "./plan";
import { construireRapport } from "./rapport";

const lire = <T>(chemin: string): T =>
  JSON.parse(readFileSync(resolve(process.cwd(), chemin), "utf8")) as T;

type Faq = { question: string; answer: string };

const proposer = (cle: string, o: Champs): Proposition | null =>
  proposerArticle({
    id: cle.slice(cle.indexOf(":") + 1),
    directAnswer: null,
    faqJson: o["faqJson"] ?? null,
    keyTakeaway: null,
    expertQuoteText: null,
    featuredImageAltFr: null,
    featuredImageAltEn: null,
  });

const appliquer = (cle: string, o: Champs, overrides: Overrides) =>
  integrerOverrides(proposer(cle, o), cle, o, overrides);

/** Rejoue le plan sur la valeur écrite : plus rien à réécrire, plus d'ambigu. */
function planVide(cle: string, o: Champs, p: Proposition, overrides: Overrides) {
  const base = { ...o, ...p.apres };
  const second = appliquer(cle, base, overrides);
  const suite = second.proposition ? [second.proposition] : [];
  expect(resume(suite)).toMatchObject({ a_reecrire: 0, ambigus: 0 });
  expect(second.proposition?.apres ?? {}).toEqual({});
  return second;
}

// ───────────────────────────── données d'essai ─────────────────────────────

const STRASBOURG = "article:48f2db78-a202-4839-9e23-60d15b2bf4e0";
const GRENOBLE = "article:8b68b8bb-e1e7-4d1e-8e18-26b7b3045e43";
const Q_STRASBOURG = "Comment les entreprises peuvent-elles financer leurs formations IA ?";
const Q_GRENOBLE = "Existe-t-il des aides publiques pour financer le référencement IA à Grenoble ?";

/** `n` questions sans rapport avec le financement, et la question à retirer au rang 3. */
function essai(n: number, visee: string): Faq[] {
  const faq: Faq[] = Array.from({ length: n - 1 }, (_, i) => ({
    question: `Quel est le point d'essai numéro ${i + 1} ?`,
    answer: `Voici la réponse d'essai numéro ${i + 1}, sur les usages de l'IA.`,
  }));
  faq.splice(2, 0, {
    question: visee,
    answer: "Selon les cas, un financement par les OPCO existe. Parlez-en à votre conseiller.",
  });
  return faq;
}

const retrait = (cle: string, faq: Faq[], retirerQuestions: string[]): Overrides => ({
  [cle]: { faqJson: { origine: empreinte(faq), retirerQuestions } },
});

describe.each([
  [STRASBOURG, Q_STRASBOURG, 8],
  [GRENOBLE, Q_GRENOBLE, 12],
])("retrait par question exacte (%s)", (cle, visee, total) => {
  const faq = essai(total, visee);
  const origine = { faqJson: faq };
  const overrides = retrait(cle, faq, [visee]);

  it("retire la seule question nommée, laisse les autres intactes, puis le plan est vide", () => {
    const r = appliquer(cle, origine, overrides);
    expect(r.ignores).toEqual([]);
    const p = r.proposition!;
    const apres = p.apres["faqJson"] as Faq[];
    expect(apres).toHaveLength(total - 1);
    expect(apres).toStrictEqual(faq.filter((f) => f.question !== visee));
    expect(p.avant["faqJson"]).toStrictEqual(faq);
    expect(ambigusNonCouverts([p])).toEqual([]);
    planVide(cle, origine, p, overrides);
  });
});

describe("refus du retrait par question", () => {
  const faq = essai(8, Q_STRASBOURG);
  const refus = (courant: Faq[], o: Record<string, unknown>, champ = "faqJson") => {
    const overrides = { [STRASBOURG]: { [champ]: o } } as unknown as Overrides;
    const r = appliquer(STRASBOURG, { faqJson: courant }, overrides);
    expect(r.ignores).toHaveLength(1);
    expect(r.proposition?.surcharges ?? []).toEqual([]);
    return r.ignores[0]!;
  };
  const entree = (courant: Faq[], retirerQuestions: unknown) => ({
    origine: empreinte(courant),
    retirerQuestions,
  });

  it("empreinte différente", () => {
    expect(refus(faq, { origine: empreinte([]), retirerQuestions: [Q_STRASBOURG] })).toContain(
      "empreinte",
    );
  });

  it("question absente, même à un caractère près", () => {
    const proche = Q_STRASBOURG.replace("IA ?", "IA?");
    expect(refus(faq, entree(faq, [proche]))).toContain("absente");
  });

  it("question en double dans la FAQ ou dans la liste", () => {
    const double = [...faq, faq[2]!];
    expect(refus(double, entree(double, [Q_STRASBOURG]))).toContain("double");
    expect(refus(faq, entree(faq, [Q_STRASBOURG, Q_STRASBOURG]))).toContain("double");
  });

  it("résultat vide", () => {
    expect(
      refus(
        faq,
        entree(
          faq,
          faq.map((f) => f.question),
        ),
      ),
    ).toContain("vide");
  });

  it("le résultat garde une mention interdite", () => {
    const sale = [...faq, { question: "Et après ?", answer: "Le CPF peut aider." }];
    expect(refus(sale, entree(sale, [Q_STRASBOURG]))).toContain("CPF");
  });

  it("liste vide, forme mêlée à une valeur, autre champ que faqJson", () => {
    expect(refus(faq, entree(faq, []))).toContain("retirerQuestions");
    expect(refus(faq, { ...entree(faq, [Q_STRASBOURG]), valeur: faq })).toContain("sans valeur");
    expect(refus(faq, entree(faq, [Q_STRASBOURG]), "keyTakeaway")).toContain("faqJson");
  });
});

// ───────────────────────────── Poitiers ─────────────────────────────

const POITIERS = "article:8c5aa019-08a6-4c66-ae0d-6ab57f8dd0ce";
const Q_CPF = "Peut-on financer une formation Axion-IA via le CPF ?";
const Q_OC = "OpenClassrooms est-il reconnu par France Compétences ?";
const COUPE = ", ce qui les rend éligibles au CPF et à certains dispositifs de financement public";

const fichier = lire<Overrides>("scripts/content-gen/retrait-financement-overrides.json");
const origines = lire<Record<string, Champs>>(
  "scripts/content-gen/retrait-financement-origines/passage-3-faq.json",
);
const origine = origines[POITIERS]!;
const faqOrigine = origine["faqJson"] as Faq[];

describe("Poitiers", () => {
  const entree = fichier[POITIERS]!["faqJson"]!;

  it("porte l'empreinte de l'origine relevée", () => {
    expect(entree.origine).toBe(empreinte(faqOrigine));
    expect(entree.origine.startsWith("05c8c772")).toBe(true);
    expect(entree.questionsGardees).toEqual([Q_OC]);
  });

  it("11 questions : la question CPF part, un seul bout de phrase est coupé", () => {
    const attendu = faqOrigine
      .filter((f) => f.question !== Q_CPF)
      .map((f) => (f.question === Q_OC ? { ...f, answer: f.answer.replace(COUPE, "") } : f));
    expect(attendu).toHaveLength(11);
    expect(attendu.find((f) => f.question === Q_OC)!.answer).not.toContain("CPF");
    const r = appliquer(POITIERS, origine, fichier);
    expect(r.ignores).toEqual([]);
    const p = r.proposition!;
    expect(p.apres["faqJson"]).toStrictEqual(attendu);
    expect(ambigusNonCouverts([p])).toEqual([]);
  });

  it("plan vide après application, question OpenClassrooms intacte", () => {
    const p = appliquer(POITIERS, origine, fichier).proposition!;
    const second = planVide(POITIERS, origine, p, fichier);
    expect((second.proposition?.regles ?? []).join("\n")).not.toContain("question reformulée");
  });

  it("sans questionsGardees, l'override est refusé (règle générale inchangée)", () => {
    const { questionsGardees: _, ...sans } = entree;
    const r = appliquer(POITIERS, origine, { [POITIERS]: { faqJson: sans } });
    expect(r.ignores.join()).toContain("à réécrire");
  });

  const refus = (o: Record<string, unknown>) => {
    const r = appliquer(POITIERS, origine, { [POITIERS]: { faqJson: o } } as unknown as Overrides);
    expect(r.ignores).toHaveLength(1);
    expect(r.proposition?.surcharges ?? []).toEqual([]);
    return r.ignores[0]!;
  };
  const valeur = () => structuredClone(entree.valeur) as Faq[];

  it("refuse une question gardée absente de l'original ou de la valeur", () => {
    expect(refus({ ...entree, questionsGardees: ["Autre question ?"] })).toContain(
      "questionsGardees",
    );
    const courte = valeur().map((f) =>
      f.question === Q_OC ? { ...f, question: "OpenClassrooms est-il reconnu ?" } : f,
    );
    expect(refus({ ...entree, valeur: courte })).toContain("questionsGardees");
  });

  it("refuse une question gardée qui nomme OPCO, CPF ou France Travail", () => {
    expect(refus({ ...entree, questionsGardees: [Q_CPF] })).toContain("questionsGardees");
  });

  it("la réponse de la question gardée reste soumise à tous les contrôles", () => {
    const sale = valeur().map((f) =>
      f.question === Q_OC ? { ...f, answer: faqOrigine[5]!.answer } : f,
    );
    expect(refus({ ...entree, valeur: sale })).toContain("interdit public");
  });

  it("aucune autre entrée du fichier ne porte questionsGardees", () => {
    const avec = Object.entries(fichier)
      .filter(([, v]) => Object.values(v).some((o) => o.questionsGardees))
      .map(([cle]) => cle);
    expect(avec).toEqual([POITIERS]);
  });
});

// ─────────────────────── Strasbourg et Grenoble (fichier) ───────────────────────

// Empreintes relevées à l'essai à blanc ; le texte d'origine n'est pas dans le dépôt.
describe.each([
  [
    "article:48f2db78-a202-4839-9e23-60d15b2bf4e0",
    "7818f9f028e2f40346f8259024b8e99cadd792f044e2b13c10b0c31ca7ec72d5",
    "Comment les entreprises peuvent-elles financer leurs formations IA ?",
  ],
  [
    "article:8b68b8bb-e1e7-4d1e-8e18-26b7b3045e43",
    "63deb63575927c0985fb328e9fb32e4b88940888af893ad4133cd7e5070787c3",
    "Existe-t-il des aides publiques pour financer le référencement IA à Grenoble ?",
  ],
])("entrée du fichier %s", (cle, origineRelevee, question) => {
  it("fige la clé, l'empreinte complète, la question exacte et la forme", () => {
    expect(fichier[cle]).toStrictEqual({
      faqJson: { origine: origineRelevee, retirerQuestions: [question] },
    });
  });
});

// ───────────────────────────── essai à blanc ─────────────────────────────

describe("rapport d'essai à blanc", () => {
  it("imprime l'empreinte complète et le bloc retirerQuestions à copier", () => {
    const faq = essai(8, Q_STRASBOURG);
    faq[2]!.answer =
      "Nos équipes partent de vos cas d'usage. Un financement par les OPCO existe selon les cas.";
    const p = proposer(STRASBOURG, { faqJson: faq })!;
    expect(p.ambigus.join()).toContain("FAQ à relire");
    const rapport = construireRapport("dry-run", [p], [], "x");
    const bloc = retrait(STRASBOURG, faq, [Q_STRASBOURG]);
    expect(rapport).toContain(empreinte(faq));
    expect(rapport).toContain(JSON.stringify(bloc, null, 2));
  });
});
