/**
 * Défauts 1 et 2 : les phrases qui affirment un résultat sans chiffre sont montrées au vérificateur
 * EN PLUS des affirmations habituelles, sans jamais changer la décision rendue sur celles-ci.
 */
import { describe, expect, it, vi } from "vitest";
import { decisionFactCheckClaude } from "../fact-check-claude";
import type { MemoireVerification } from "../memoire-verification-finale";
import { retenueSansRelecture } from "../../quality/phrases-sans-preuve-publication";

const PROMESSE = "Votre chiffre d'affaires va doubler en trois mois.";
const CLIENT = "La société Duval a récupéré deux jours par semaine.";
const base = { jobId: "j1", contentType: "blog_article" };

function verificateur(statut: "verifiee" | "non-verifiee") {
  return vi.fn(async (a: { affirmations: ReadonlyArray<string> }) => ({
    verdicts: a.affirmations.map((affirmation) => ({
      affirmation,
      statut,
      sources: ["https://www.insee.fr/a"],
      note: "note",
    })),
    sources: [{ url: "https://www.insee.fr/a", title: "INSEE" }],
    recherches: 1,
    coutUsd: 0.1,
  }));
}

describe("phrases sans chiffre montrées au vérificateur de faits", () => {
  it("texte sans chiffre : la promesse et le client nommé sont envoyés, sans barrière", async () => {
    const verifier = verificateur("non-verifiee");
    const d = await decisionFactCheckClaude(
      { ...base, texte: `<p>${PROMESSE}</p><p>${CLIENT}</p>` },
      verifier,
    );
    expect(verifier).toHaveBeenCalledTimes(1);
    expect(verifier.mock.calls[0]![0].affirmations).toEqual([PROMESSE, CLIENT]);
    expect(d.barriere).toBeNull();
    expect(d.affirmations).toBe(0);
    expect(d.coutUsd).toBeCloseTo(0.1);
    expect(d.phrasesSansPreuve).toEqual([
      { phrase: PROMESSE, genre: "promesse", verdict: "non-confirmee", note: "note" },
      { phrase: CLIENT, genre: "client-nomme", verdict: "non-confirmee", note: "note" },
    ]);
  });

  it("avec une affirmation chiffrée : appel à part, la décision sur le chiffre ne bouge pas", async () => {
    const chiffre = "Selon l'INSEE, 26 % des PME utilisent l'IA.";
    const verifier = verificateur("verifiee");
    const d = await decisionFactCheckClaude(
      { ...base, texte: `<p>${chiffre}</p><p>${CLIENT}</p>` },
      verifier,
    );
    expect(verifier.mock.calls.map((c) => c[0].affirmations)).toEqual([[chiffre], [CLIENT]]);
    expect(d.barriere).toBeNull();
    expect(d.affirmations).toBe(1);
    expect(d.phrasesSansPreuve?.[0]?.verdict).toBe("confirmee");
  });

  it("panne du vérificateur sur ces phrases : note « non examinée », jamais une barrière", async () => {
    const verifier = vi.fn(async () => {
      throw new Error("plafond");
    });
    const d = await decisionFactCheckClaude({ ...base, texte: `<p>${PROMESSE}</p>` }, verifier);
    expect(d.barriere).toBeNull();
    expect(d.phrasesSansPreuve).toEqual([
      { phrase: PROMESSE, genre: "promesse", verdict: "non-examinee" },
    ]);
  });

  it("aucune phrase de ce genre : rien d'ajouté, aucun appel de plus", async () => {
    const verifier = verificateur("verifiee");
    const d = await decisionFactCheckClaude(
      { ...base, texte: "<p>Un texte simple.</p>" },
      verifier,
    );
    expect(verifier).not.toHaveBeenCalled();
    expect("phrasesSansPreuve" in d).toBe(false);
  });

  it("équipe éditoriale : même chose, et une reprise ne repaie pas le lot", async () => {
    let memoire: MemoireVerification | null = null;
    const verifierFinal = vi.fn(async (a: { phrases: ReadonlyArray<string> }) => ({
      phrases: a.phrases.map((phrase) => ({ phrase, statut: "a_retirer" as const, note: "n" })),
      aRetirer: [...a.phrases],
      recherches: 1,
      lectures: 0,
      coutUsd: 0.2,
      sources: [],
    }));
    const options = {
      env: { CONTENT_EQUIPE_EDITORIALE: "true" },
      verifierFinal: verifierFinal as never,
      memoire: {
        lire: () => memoire,
        enregistrer: async (m: MemoireVerification) => {
          memoire = m;
        },
      },
    };
    const args = { ...base, texte: `<p>${PROMESSE}</p>` };
    const un = await decisionFactCheckClaude(args, undefined, options);
    const deux = await decisionFactCheckClaude(args, undefined, options);
    expect(un.barriere).toBeNull();
    expect(un.phrasesARetirer).toBeUndefined();
    expect(un.phrasesSansPreuve?.[0]?.verdict).toBe("non-confirmee");
    expect(deux.phrasesSansPreuve).toEqual(un.phrasesSansPreuve);
    expect(verifierFinal).toHaveBeenCalledTimes(1);
  });

  it("client chiffré déjà vérifié avec les affirmations : verdict repris, sans second appel", async () => {
    const lien = '<a href="https://www.francenum.gouv.fr/">France Num</a>';
    const texte = `<p>La société Duval a réduit ses coûts de 30 %, selon ${lien}.</p>`;
    const phrase = "La société Duval a réduit ses coûts de 30 %, selon France Num.";
    const verifier = verificateur("verifiee");
    const d = await decisionFactCheckClaude({ ...base, texte }, verifier);
    expect(verifier).toHaveBeenCalledTimes(1);
    expect(d.phrasesSansPreuve).toEqual([{ phrase, genre: "client-nomme", verdict: "confirmee" }]);
    // Et la publication sans relecture ne le garde plus.
    expect(
      retenueSansRelecture({
        contentType: "blog_article",
        output: { bodyHtml: texte, phrasesSansPreuve: d.phrasesSansPreuve },
        inputPayload: {},
      }),
    ).toBeNull();
  });

  it("équipe éditoriale : le verdict « confirmée » est repris de la même façon", async () => {
    const texte = "<p>La société Duval a réduit ses coûts de 30 %.</p>";
    const verifierFinal = vi.fn(async (a: { phrases: ReadonlyArray<string> }) => ({
      phrases: a.phrases.map((phrase) => ({ phrase, statut: "confirmee" as const, note: "" })),
      aRetirer: [],
      recherches: 1,
      lectures: 0,
      coutUsd: 0.2,
      sources: [{ url: "https://www.insee.fr/a", title: "INSEE" }],
    }));
    const d = await decisionFactCheckClaude({ ...base, texte }, undefined, {
      env: { CONTENT_EQUIPE_EDITORIALE: "true" },
      verifierFinal: verifierFinal as never,
    });
    expect(verifierFinal).toHaveBeenCalledTimes(1);
    expect(d.phrasesSansPreuve?.[0]?.verdict).toBe("confirmee");
  });

  it("client chiffré non confirmé : aucun verdict ajouté", async () => {
    const d = await decisionFactCheckClaude(
      { ...base, texte: "<p>La société Duval a réduit ses coûts de 30 %.</p>" },
      verificateur("non-verifiee"),
    );
    expect("phrasesSansPreuve" in d).toBe(false);
    expect(d.barriere).not.toBeNull();
  });
});
