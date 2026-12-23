import { describe, expect, it } from "vitest";
import {
  evaluerG1,
  evaluerG2,
  evaluerG3,
  evaluerG4,
  evaluerG5,
  evaluerG6,
  evaluerG7,
  evaluerG8,
  evaluerNotesGeo,
} from "../criteres/geo";
import { decider } from "../decision-unique";
import { evaluerPorte } from "../porte";
import { notesGeo } from "../registre";
import { contenuValide, contexteValide, mots } from "./fixtures";

const c = (corpsHtml: string, surcharge = {}) => contenuValide({ corpsHtml, ...surcharge });
const faq = (n: number, motsReponse = 50, fin = "?") =>
  "<h2>Questions fréquentes</h2>" +
  Array.from(
    { length: n },
    (_, i) => `<h3>Question numéro ${i + 1} sur le sujet${fin}</h3><p>${mots(motsReponse)}</p>`,
  ).join("");
const reponse = (n = 50, debut = "") => `<p data-aeo="answer">${debut} ${mots(n)}</p>`;

describe("G1 : H2 en questions", () => {
  it("conforme : 2 questions sur 3", () => {
    expect(
      evaluerG1(c("<h2>Que faire ?</h2><h2>Combien ça coûte ?</h2><h2>Les étapes</h2>")).statut,
    ).toBe("ok");
  });
  it("défaut : 1 question sur 3", () => {
    expect(evaluerG1(c("<h2>Que faire ?</h2><h2>Les coûts</h2><h2>Les étapes</h2>")).statut).toBe(
      "echec",
    );
  });
  it("gabarit faq : 100 % exigé", () => {
    const h = "<h2>Que faire ?</h2><h2>Combien ça coûte ?</h2><h2>Les étapes</h2>";
    expect(evaluerG1(c(h, { gabarit: "faq" })).statut).toBe("echec");
  });
  it("ignore les sections fixes", () => {
    expect(
      evaluerG1(c("<h2>Que faire ?</h2><h2>Questions fréquentes</h2><h2>Sources</h2>")).statut,
    ).toBe("ok");
  });
});

describe("G2 : FAQ de 5 à 8 questions en « ? »", () => {
  it("conforme", () => expect(evaluerG2(c(faq(6))).statut).toBe("ok"));
  it("défaut : 3 questions", () => expect(evaluerG2(c(faq(3))).statut).toBe("echec"));
  it("défaut : sans « ? »", () => expect(evaluerG2(c(faq(6, 50, " ."))).statut).toBe("echec"));
  it("défaut : pas de FAQ", () =>
    expect(evaluerG2(c("<h2>Que faire ?</h2>")).statut).toBe("echec"));
});

describe("G3 : réponses de FAQ de 40 à 60 mots", () => {
  it("conforme", () => expect(evaluerG3(c(faq(5, 50))).statut).toBe("ok"));
  it("défaut : réponses de 20 mots", () => expect(evaluerG3(c(faq(5, 20))).statut).toBe("echec"));
});

describe("G4 : phrase de définition", () => {
  it("conforme", () => {
    const h = "<p>Un agent IA est un logiciel qui accomplit une tâche seul. Voici comment.</p>";
    expect(evaluerG4(c(h, { directAnswer: null })).statut).toBe("ok");
  });
  it("défaut : aucune définition dans les 300 premiers mots", () => {
    expect(
      evaluerG4(c(`<p>${mots(400)}</p><p>Un agent est un logiciel.</p>`, { directAnswer: null }))
        .statut,
    ).toBe("echec");
  });
});

describe("G5 : chiffre sourcé avec année", () => {
  const lien = '<a href="https://www.insee.fr/x">Insee</a>';
  it("conforme : année présente", () => {
    expect(
      evaluerG5(c(`<p>Selon ${lien}, 42 % des PME utilisent l'IA en 2025.</p>`), contexteValide())
        .statut,
    ).toBe("ok");
  });
  it("défaut : chiffre et lien sans année", () => {
    expect(
      evaluerG5(c(`<p>Selon ${lien}, 42 % des PME utilisent l'IA.</p>`), contexteValide()).statut,
    ).toBe("echec");
  });
  it("sans chiffre : rien à dater", () => {
    expect(evaluerG5(c(`<p>Selon ${lien}, les PME s'équipent.</p>`), contexteValide()).statut).toBe(
      "ok",
    );
  });
});

describe("G6 : liste ou tableau", () => {
  it("conforme : une liste", () => expect(evaluerG6(c("<ul><li>a</li></ul>")).statut).toBe("ok"));
  it("défaut : ni liste ni tableau", () =>
    expect(evaluerG6(c("<p>texte</p>")).statut).toBe("echec"));
  const petit =
    "<table><thead><tr><th>a</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table>";
  const grand =
    "<table><thead><tr><th>a</th></tr></thead><tbody><tr><td>1</td></tr><tr><td>2</td></tr><tr><td>3</td></tr></tbody></table>";
  it("guide : tableau de 3 lignes accepté, tableau trop court refusé", () => {
    expect(evaluerG6(c(grand, { gabarit: "guide" })).statut).toBe("ok");
    expect(evaluerG6(c(petit, { gabarit: "guide" })).statut).toBe("echec");
  });
});

describe("G7 : actualité", () => {
  const actu = { contentType: "blog_from_rss", directAnswer: null };
  it("conforme : date, source, acteur", () => {
    const h =
      "<p>Le 12 décembre 2026, la Commission européenne a publié un texte, selon Les Echos.</p>";
    expect(evaluerG7(c(h, actu)).statut).toBe("ok");
  });
  it("défaut : rien de tout cela", () => {
    expect(evaluerG7(c("<p>un texte a été publié récemment sur le sujet.</p>", actu)).statut).toBe(
      "echec",
    );
  });
  it("sans objet pour un article non actualité", () => {
    expect(evaluerG7(c("<p>rien</p>")).statut).toBe("ok");
  });
});

describe("G8 : réponse en tête de section", () => {
  const sec = (r: string) => `<h2>Que faire ?</h2>${r}`;
  it("conforme : 40-60 mots, sans pronom", () => {
    expect(evaluerG8(c(sec(reponse(50)) + sec(reponse(45)))).statut).toBe("ok");
  });
  it("défaut : réponse trop courte", () => {
    expect(evaluerG8(c(sec(reponse(10)) + sec(reponse(10)))).statut).toBe("echec");
  });
  it("défaut : pronom de reprise en premier mot", () => {
    expect(evaluerG8(c(sec('<p data-aeo="answer">Elle ' + mots(48) + "</p>"))).statut).toBe(
      "echec",
    );
  });
  it("défaut : pas de paragraphe data-aeo", () => {
    expect(evaluerG8(c(sec(`<p>${mots(50)}</p>`))).statut).toBe("echec");
  });
});

describe("notes GEO : jamais bloquantes", () => {
  it("huit notes déclarées", () => {
    expect(notesGeo().map((n) => n.id)).toEqual(["G1", "G2", "G3", "G4", "G5", "G6", "G7", "G8"]);
  });

  it("un article avec toutes les mesures en défaut reste publiable", () => {
    const mauvais = contenuValide({
      contentType: "blog_from_rss",
      gabarit: "guide",
      directAnswer: null,
      corpsHtml: [
        "<h2>Les enjeux</h2><p>texte sans rien de tout cela.</p>",
        "<h2>Les coûts</h2><p>autre texte.</p>",
        "<h2>Questions fréquentes</h2><h3>Pourquoi</h3><p>court</p>",
      ].join(""),
    });
    const x = contexteValide();
    // Contrôle : les huit notes sont bien toutes en défaut (G7 compris : actualité).
    const notes = evaluerNotesGeo(mauvais, x).map((n) => n.id);
    expect(notes).toEqual(expect.arrayContaining(["G1", "G3", "G4", "G6", "G7", "G8"]));

    const sain = contenuValide();
    const verdictSain = evaluerPorte(sain, x);
    const decisionSaine = decider(verdictSain, sain, x);
    expect(decisionSaine.bloque).toBe(false);

    // Le verdict de la porte ne change pas, et la décision ne bloque pas à cause des notes GEO.
    const avecNotes = contenuValide({ gabarit: "guide", corpsHtml: "<p>x</p>" + sain.corpsHtml });
    const d = decider(evaluerPorte(avecNotes, x), avecNotes, x);
    expect(d.criteresFond.some((id) => id.startsWith("G"))).toBe(false);
    expect(d.motifsFond.some((m) => /^G\d/.test(m))).toBe(false);
    const geo = d.notesForme.filter((n) => /\bG\d\b/.test(n));
    expect(geo.length).toBeGreaterThan(0);
  });
});
