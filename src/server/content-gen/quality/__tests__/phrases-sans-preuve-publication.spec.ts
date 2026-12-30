import { describe, expect, it } from "vitest";
import { noteDeRelecture, retenueSansRelecture } from "../phrases-sans-preuve-publication";

const lien = '<a href="https://www.francenum.gouv.fr/">France Num</a>';
const CLIENT = "La société Duval a récupéré deux jours par semaine, selon France Num.";
const sourcee = `<p>La société Duval a récupéré deux jours par semaine, selon ${lien}.</p>`;
const voir = (output: Record<string, unknown>, inputPayload: unknown = {}) =>
  retenueSansRelecture({ contentType: "blog_article", output, inputPayload });

describe("publication sans relecture humaine : une phrase sans preuve garde l'article", () => {
  it("promesse : motif clair, en français, avec la phrase", () => {
    const motif = voir({ bodyHtml: "<p>Vos ventes vont doubler.</p>" });
    expect(motif).toContain("Promesse de résultat");
    expect(motif).toContain("« Vos ventes vont doubler. »");
  });

  it("client nommé : gardé, même quand le vérificateur dit oui sans lien dans le paragraphe", () => {
    const phrase = "La société Duval a récupéré deux jours par semaine.";
    const motif = voir({
      bodyHtml: `<p>${phrase}</p>`,
      phrasesSansPreuve: [{ phrase, genre: "client-nomme", verdict: "confirmee" }],
    });
    expect(motif).toContain("Client ou personne nommés");
  });

  it("client nommé avec un lien : gardé, sauf si le vérificateur l'a confirmé", () => {
    expect(voir({ bodyHtml: sourcee })).not.toBeNull();
    const avec = (verdict: string) =>
      voir({
        bodyHtml: sourcee,
        phrasesSansPreuve: [{ phrase: CLIENT, genre: "client-nomme", verdict }],
      });
    expect(avec("confirmee")).toBeNull();
    expect(avec("non-confirmee")).not.toBeNull();
    expect(avec("non-examinee")).not.toBeNull();
  });

  it("une promesse n'est jamais libérée par le vérificateur", () => {
    const phrase = "Vos ventes vont doubler.";
    expect(
      voir({
        bodyHtml: `<p>${phrase} ${lien}</p>`,
        phrasesSansPreuve: [{ phrase, genre: "promesse", verdict: "confirmee" }],
      }),
    ).not.toBeNull();
  });

  it("article sain : rien ne le garde", () => {
    expect(voir({ bodyHtml: "<p>Commencez par une seule tâche.</p>" })).toBeNull();
  });

  it("actualité : une entreprise nommée par la dépêche ne garde pas l'article", () => {
    const output = { bodyHtml: "<p>La société Duval a doublé ses ventes.</p>" };
    const inputPayload = { rssTitle: "Duval double ses ventes" };
    expect(retenueSansRelecture({ contentType: "blog_from_rss", output, inputPayload })).toBeNull();
    // Hors actualité, le texte d'entrée n'est pas une dépêche : il ne libère rien.
    expect(voir(output, inputPayload)).not.toBeNull();
  });
});

describe("voie avec relecture : simple note", () => {
  it("nomme les phrases et dit qu'elles ne bloquent pas", () => {
    const note = noteDeRelecture({
      contentType: "blog_article",
      output: { bodyHtml: "<p>Vos ventes vont doubler.</p>" },
      inputPayload: {},
    });
    expect(note).toContain("Vos ventes vont doubler.");
    expect(note).toContain("n'empêche pas d'approuver");
  });
  it("rien à dire : null", () => {
    expect(
      noteDeRelecture({ contentType: "blog_article", output: null, inputPayload: null }),
    ).toBeNull();
  });
});
