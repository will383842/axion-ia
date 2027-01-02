/** Train 17, relecture : la liste « Sources » et le doute quand elle est trop courte. Textes inventés. */
import { describe, expect, it } from "vitest";
import {
  motifSourcesInsuffisantes,
  preuvesDuTableau,
  preuvesGardees,
  sourcesAListe,
} from "./sources-citees";

const A = "https://www.insee.fr/fr/statistiques/1";
const B = "https://www.legifrance.gouv.fr/loi";
const C = "https://www.cnil.fr/fr/page";
const faits = [
  { url: A, editeur: "Insee" },
  { url: B, editeur: "Légifrance" },
  { url: C, editeur: "Cnil" },
];
const article = (bodyHtml: string) => ({
  directAnswer: "Réponse.",
  bodyHtml,
  faq: [],
  h1DansSortieBrute: false,
});
const UNE = article(`<h2>Quoi ?</h2><p>Selon <a href="${A}">cette page</a>, tout va bien.</p>`);

describe("preuves du vérificateur", () => {
  const ligne = (affirmation: string, verdict: string, sourceUrl: string | null) => ({
    affirmation,
    verdict,
    sourceUrl,
  });

  it("seul un verdict confirmé avec adresse fait une preuve", () => {
    const t = [
      ligne("Une phrase confirmée.", "confirme", B),
      ligne("Une phrase confirmée sans page.", "confirme", null),
      ligne("Une phrase à retirer.", "a_retirer", C),
      ligne("Une phrase à nuancer.", "a_nuancer", C),
    ];
    expect(preuvesDuTableau(t)).toEqual([{ phrase: "Une phrase confirmée.", url: B }]);
  });

  it("une phrase partie de l'article n'est plus une preuve", () => {
    const p = { phrase: "Le délai maximal est de 60 jours.", url: B };
    expect(preuvesGardees(article(`<h2>Q ?</h2><p>${p.phrase}</p>`), [p])).toEqual([p]);
    expect(preuvesGardees(UNE, [p])).toEqual([]);
  });
});

describe("liste et doute", () => {
  it("dossier de 3 sources, une seule liée : doute, avec le compte que fera B11", () => {
    expect(sourcesAListe({ article: UNE, faits }).map((f) => f.url)).toEqual([A]);
    expect(motifSourcesInsuffisantes({ article: UNE, faits })).toContain("1 sur 2");
  });

  it("une deuxième source a servi de preuve : listée, plus de doute", () => {
    const c = { article: UNE, faits, sourcesProuvees: [B] };
    expect(sourcesAListe(c).map((f) => f.url)).toEqual([A, B]);
    expect(motifSourcesInsuffisantes(c)).toBeNull();
  });

  it("la même page écrite de deux façons ne fait pas deux sources", () => {
    const c = { article: UNE, faits, sourcesProuvees: [`${A}/#partie`] };
    expect(sourcesAListe(c)).toHaveLength(1);
    expect(motifSourcesInsuffisantes(c)).toContain("1 sur 2");
  });

  it("une adresse hors du dossier n'est jamais listée", () => {
    const c = { article: UNE, faits, sourcesProuvees: ["https://exemple.fr/x"] };
    expect(sourcesAListe(c).map((f) => f.url)).toEqual([A]);
  });

  it("dossier mince : déjà signalé, aucun second doute", () => {
    expect(motifSourcesInsuffisantes({ article: UNE, faits: faits.slice(0, 1) })).toBeNull();
  });
});
