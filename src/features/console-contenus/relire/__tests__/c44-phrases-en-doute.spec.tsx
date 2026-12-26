// C44 (lot B) : la fiche de relecture montre chaque phrase en doute et son motif en français,
// tolère les anciennes données, et n'injecte jamais de HTML.
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PointsEnDoute } from "../PointsEnDoute";
import { notesLisibles, pointsEnDoute } from "../points-en-doute";

const base = { title: "Titre", bodyHtml: "<p>Texte neutre.</p>" };
const html = (sortie: unknown) =>
  renderToStaticMarkup(<PointsEnDoute points={pointsEnDoute("blog_from_title", sortie)} />);

describe("phrases en doute", () => {
  it("affirmation à nuancer, barrière des faits : phrase et motif en français", () => {
    const rendu = html({
      ...base,
      chaine: {
        corrections: [
          {
            section: 0,
            probleme: "affirmation_a_nuancer : trop général",
            demandeePar: "verificateur",
            verification: { affirmation: "Toutes les PME y gagnent." },
          },
        ],
      },
      barrieresRelecture: [
        {
          code: "fact-check-claude",
          libelle: "Fait non vérifié",
          detail: { constats: [{ statut: "non-verifiee", affirmation: "90 % des PME." }] },
        },
      ],
    });
    expect(rendu).toContain("Toutes les PME y gagnent.");
    expect(rendu).toContain("Affirmation à nuancer : trop général (section 1)");
    expect(rendu).toContain("90 % des PME.");
    expect(rendu).toContain("Fait non vérifié");
    expect(rendu).not.toContain("affirmation_a_nuancer");
    expect(rendu).not.toContain("fact-check-claude");
  });

  it("code inconnu : « Point à vérifier » et le motif fourni, jamais le code", () => {
    const rendu = html({
      ...base,
      chaine: { corrections: [{ probleme: "code_tout_neuf", attendu: "Citer la source." }] },
    });
    expect(rendu).toContain("Point à vérifier : Citer la source.");
    expect(rendu).not.toContain("code_tout_neuf");
  });

  it("un prix hors grille est montré avec sa phrase", () => {
    const rendu = html({ title: "T", bodyHtml: "<p>Notre audit IA coûte 3 500 € HT.</p>" });
    expect(rendu).toContain("Notre audit IA coûte 3 500 € HT.");
    expect(rendu).toContain("À corriger avant d&#x27;approuver");
  });

  it("anciens jobs et valeurs mal formées : aucune exception, rien d'inventé", () => {
    expect(pointsEnDoute("blog_from_title", base)).toEqual([]);
    for (const sortie of [null, 12, "x", []]) {
      expect(pointsEnDoute("blog_from_title", sortie)).toEqual([]);
    }
    expect(() =>
      html({
        ...base,
        chaine: { corrections: "pas une liste", relectureObligatoire: "oui" },
        barrieresRelecture: [null, 3, { detail: { constats: {} } }],
        doctrineHardFaults: {},
      }),
    ).not.toThrow();
  });

  it("le texte est échappé", () => {
    const rendu = html({
      ...base,
      chaine: {
        corrections: [{ probleme: "Voir", phrase: '<img src=x onerror="alert(1)">' }],
      },
    });
    expect(rendu).not.toContain("<img");
    expect(rendu).toContain("&lt;img");
  });

  it("les notes perdent leurs étiquettes internes", () => {
    expect(notesLisibles("[C44] fond non corrigé, relecture humaine")).toBe(
      "fond non corrigé, relecture humaine",
    );
    expect(notesLisibles(null)).toBe("");
  });
});

describe("motif écrit par la chaîne", () => {
  it.each([
    ["arret_chaine", "La rédaction s&#x27;est arrêtée avant la fin"],
    ["fait_non_source", "Un fait ou un chiffre n&#x27;a pas de source"],
    ["phrase_non_examinee", "Phrase non vérifiée"],
  ])("%s : libellé en français", (code, libelle) => {
    const rendu = html({ ...base, chaine: { corrections: [{ probleme: code }] } });
    expect(rendu).toContain(libelle);
    expect(rendu).not.toContain(code);
  });

  it("`motif` est lu en priorité sur `attendu`", () => {
    const rendu = html({
      ...base,
      chaine: {
        correctionsARelire: [
          { probleme: "fait_non_source", motif: "Aucune source datée.", attendu: "Réécrire." },
        ],
      },
    });
    expect(rendu).toContain("Un fait ou un chiffre n&#x27;a pas de source : Aucune source datée.");
    expect(rendu).not.toContain("Réécrire.");
  });
});
