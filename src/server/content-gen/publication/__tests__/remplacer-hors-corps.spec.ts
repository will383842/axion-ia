import { describe, expect, it } from "vitest";
import { remplacerPassage, textesFaq } from "../remplacer-hors-corps";

const faq = [
  { question: "Que fait l’équipe ?", answer: "Elle relit chaque page avant envoi." },
  { q: "Quand ?", a: "Après un échange." },
];

describe("remplacerPassage, texte", () => {
  it("une occurrence : remplacée", () => {
    expect(remplacerPassage("Un gain de temps réel.", "de temps", "de marge")).toEqual({
      ok: true,
      valeur: "Un gain de marge réel.",
    });
  });
  it("zéro occurrence : refus", () => {
    expect(remplacerPassage("Un gain.", "absent", "x")).toEqual({ ok: false, occurrences: 0 });
    expect(remplacerPassage(null, "absent", "x")).toEqual({ ok: false, occurrences: 0 });
  });
  it("deux occurrences : refus, y compris chevauchantes", () => {
    expect(remplacerPassage("a b a b", "a b", "x")).toEqual({ ok: false, occurrences: 2 });
    expect(remplacerPassage("aaa", "aa", "x")).toEqual({ ok: false, occurrences: 2 });
  });
  it("apostrophes droites et courbes égales, dans les deux sens", () => {
    expect(remplacerPassage("Avec l’outil.", "l'outil", "la méthode")).toEqual({
      ok: true,
      valeur: "Avec la méthode.",
    });
    expect(remplacerPassage("Avec l'outil.", "l’outil", "la méthode")).toEqual({
      ok: true,
      valeur: "Avec la méthode.",
    });
  });
  it("les « $ » du nouveau texte sont gardés tels quels", () => {
    expect(remplacerPassage("abc", "b", "$&")).toEqual({ ok: true, valeur: "a$&c" });
  });
});

describe("remplacerPassage, FAQ", () => {
  it("tableau : une réponse corrigée, structure gardée, original intact", () => {
    const r = remplacerPassage(faq, "avant envoi", "avant publication");
    expect(r).toEqual({
      ok: true,
      valeur: [{ ...faq[0], answer: "Elle relit chaque page avant publication." }, faq[1]],
    });
    expect(faq[0]!.answer).toBe("Elle relit chaque page avant envoi.");
  });
  it("enveloppée : le reste de l'enveloppe est gardé et n'est pas compté", () => {
    const env = { outline: ["Que fait l’équipe ?"], faq };
    expect(remplacerPassage(env, "Que fait l'équipe", "Que fait le cabinet")).toEqual({
      ok: true,
      valeur: {
        outline: env.outline,
        faq: [{ ...faq[0], question: "Que fait le cabinet ?" }, faq[1]],
      },
    });
  });
  it("forme schema.org (acceptedAnswer)", () => {
    const v = { mainEntity: [{ name: "Quoi ?", acceptedAnswer: { text: "Une relecture." } }] };
    expect(remplacerPassage(v, "relecture", "vérification")).toEqual({
      ok: true,
      valeur: {
        mainEntity: [{ name: "Quoi ?", acceptedAnswer: { text: "Une vérification." } }],
      },
    });
  });
  it("deux occurrences réparties sur deux entrées : refus", () => {
    const v = [
      { question: "A ?", answer: "même phrase" },
      { question: "B ?", answer: "même phrase" },
    ];
    expect(remplacerPassage(v, "même phrase", "x")).toEqual({ ok: false, occurrences: 2 });
  });
  it("textesFaq liste les textes à copier", () => {
    expect(textesFaq({ faq })).toEqual([
      "Que fait l’équipe ?",
      "Elle relit chaque page avant envoi.",
      "Quand ?",
      "Après un échange.",
    ]);
    expect(textesFaq(null)).toEqual([]);
  });
});
