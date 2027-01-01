/** Un chiffre calculé de l'exemple, refusé ailleurs : le renvoi dit comment écrire la phrase. */
import { describe, expect, it } from "vitest";
import { analyserArticle, type EntreeRedaction } from "./redacteur";

const entree = {
  brief: { motCle: "ranger dossiers", intention: "information", questions: [] },
  structure: {
    h1: "Ranger ses dossiers",
    planHn: [{ type: "informatif", intitule: "Quel résultat ?" }],
    gabaritCible: "guide",
    liensInternes: [],
    fourchetteMots: { min: 10, max: 3000 },
    faqPrevue: [],
    angleUnique: "a",
  },
  faits: [],
  maintenant: new Date("2026-12-26T00:00:00Z"),
} as unknown as EntreeRedaction;

const section =
  "<h2>Quel résultat ?</h2><p>Hypothèses de calcul : outil à 3 600 € par an.</p>" +
  "<table><thead><tr><th>Poste</th><th>Sans l'IA</th><th>Avec l'IA</th></tr></thead><tbody>" +
  "<tr><td>Résultat</td><td>90 000 €</td><td>95 400 €</td></tr></tbody></table>" +
  "<p>Ce texte parle d'autre chose.</p>";

const renvois = (suite: string) =>
  analyserArticle(entree, {
    directAnswer: "",
    bodyHtml: `${section}<p>${suite}</p>`,
    faq: [],
    h1DansSortieBrute: false,
  })
    .filter((c) => c.probleme === "chiffre_hors_dossier")
    .map((c) => c.attendu);

describe("renvoi d'un chiffre calculé de l'exemple", () => {
  it("dit d'écrire la phrase avec la ligne et la colonne", () => {
    const [attendu] = renvois("Le total atteint 95 400 € au bout du compte.");
    expect(attendu).toContain("recopie le libellé d'UNE ligne");
    expect(attendu).toContain("nomme la colonne de chaque montant");
  });

  it("un chiffre étranger à l'exemple garde le renvoi « retirer ou sourcer »", () => {
    expect(renvois("Le marché pèse 7 123 € au bout du compte.")).toEqual([
      expect.stringContaining("ou le sourcer dans le dossier"),
    ]);
  });
});
