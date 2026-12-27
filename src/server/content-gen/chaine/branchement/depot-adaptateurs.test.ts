import { describe, expect, it } from "vitest";
import type { SujetPlan365 } from "../../plan-365/types";
import type { ContenuARelire } from "../orchestrateur";
import { MARQUEUR_FACT_CHECK_CLAUDE } from "./adaptateurs";
import {
  articleDeposeDepuisSortie,
  intitulesH2,
  sortieDepotApresRelecture,
  sourcesDeclarees,
  structureDepuisArticle,
} from "./depot-adaptateurs";

const sujet: SujetPlan365 = {
  n: 4,
  jourCible: "2026-12-04",
  id: "E04",
  question: "Peut-on enfin arrêter de saisir les notes de frais à la main ?",
  motCle: "automatiser les notes de frais",
  intention: "information",
  modele: "guide",
  cta: "diagnostic",
  cible: "PME",
  secteurSlug: null,
  activiteSlug: null,
  titreDate: false,
};

const corps =
  '<h2>Que peut-on automatiser ?</h2><p>Texte <a href="/fr/contact">contact</a> <a href="/fr/appel">rdv</a>.</p>' +
  "<h2>Quels coûts ?</h2><p>Autre texte.</p>" +
  '<section id="sources-axion"><h2>Sources</h2><ul><li><a href="https://www.insee.fr/a" target="_blank">Insee</a></li>' +
  '<li><a href="https://www.insee.fr/a">Doublon</a></li><li><a href="https://www.dgfip.fr/b">DGFiP</a></li></ul></section>';

const sortie = {
  title: sujet.question,
  slug: "notes-de-frais",
  metaTitle: "Notes de frais",
  metaDescription: "Une méta de l'auteur.",
  tags: ["notes"],
  directAnswer: "Oui, en grande partie.",
  bodyHtml: corps,
  faq: [{ question: "Combien ?", answer: "Peu." }],
  heroImageAssetId: "img1",
  outlineSimhash: "abc",
  depotManuel: { origine: "redige-hors-application" },
};

describe("articleDeposeDepuisSortie", () => {
  it("reconstitue l'article, les sources déclarées (dédoublonnées) et la structure", () => {
    const d = articleDeposeDepuisSortie(sortie, sujet, "job-1")!;
    expect(d.contenuId).toBe("job-1");
    expect(d.titre).toBe(sujet.question);
    expect(d.sourcesDeclarees).toEqual([
      { url: "https://www.insee.fr/a", titre: "Insee" },
      { url: "https://www.dgfip.fr/b", titre: "DGFiP" },
    ]);
    expect(d.structure.planHn.map((p) => p.intitule)).toEqual([
      "Que peut-on automatiser ?",
      "Quels coûts ?",
    ]); // « Sources » n'est pas une section à relire
    expect(d.structure.liensInternes).toEqual(["/fr/contact"]); // jamais /appel
    expect(d.structure.h1).toBe(sujet.question);
    expect(d.motCle).toBe(sujet.motCle);
    expect(d.reecritureAutorisee).toBeUndefined(); // défaut du propriétaire : oui (Q5)
  });

  it("aucune page lue, aucune question ni angle inventés", () => {
    const s = structureDepuisArticle(corps, sujet, 1200);
    expect(s.pagesLues).toEqual([]);
    expect(s.questionsEcartees).toEqual([]);
    expect(s.apportsReserves).toEqual([]);
    expect(s.fourchetteMots.methode).toBe("repli-gabarit");
    expect(s.fourchetteMots.min).toBeLessThanOrEqual(960);
    expect(s.fourchetteMots.max).toBeGreaterThanOrEqual(1440);
  });

  it("sortie inexploitable : null (le job passe en relecture humaine)", () => {
    expect(articleDeposeDepuisSortie(null, sujet, "j")).toBeNull();
    expect(articleDeposeDepuisSortie({ ...sortie, bodyHtml: " " }, sujet, "j")).toBeNull();
    expect(articleDeposeDepuisSortie({ ...sortie, directAnswer: "" }, sujet, "j")).toBeNull();
  });

  it("intitulesH2 et sourcesDeclarees tolèrent un corps sans section", () => {
    expect(intitulesH2("<p>x</p>")).toEqual([]);
    expect(sourcesDeclarees("<p>x</p>")).toEqual([]);
  });
});

const contenu = (o: Partial<ContenuARelire> = {}): ContenuARelire => ({
  contenuId: "job-1",
  titre: "Titre",
  metaDescription: "Méta recalculée par la chaîne.",
  article: {
    directAnswer: "Oui, plus vite.",
    bodyHtml: '<h2>Partie</h2><p>Nouveau texte.</p><a href="/fr/appel">rdv</a>',
    faq: [{ question: "Q ?", answer: "R." }],
    h1DansSortieBrute: false,
  },
  faits: [],
  note: 90,
  versionPorte: "porte-v1",
  reecrituresFaites: 0,
  coutUsd: 0.8,
  relectureObligatoire: false,
  ...o,
});

describe("sortieDepotApresRelecture", () => {
  it("GARDE les choix de l'auteur (titre, slug, méta, étiquettes, photo, empreinte) et ne remplace que le texte", () => {
    const r = sortieDepotApresRelecture(sortie, contenu(), sujet);
    expect(r["slug"]).toBe("notes-de-frais");
    expect(r["metaTitle"]).toBe("Notes de frais");
    expect(r["metaDescription"]).toBe("Une méta de l'auteur.");
    expect(r["tags"]).toEqual(["notes"]);
    expect(r["heroImageAssetId"]).toBe("img1");
    expect(r["outlineSimhash"]).toBe("abc");
    expect(r["depotManuel"]).toEqual({ origine: "redige-hors-application" });
    expect(r["directAnswer"]).toBe("Oui, plus vite.");
    expect(String(r["bodyHtml"])).toContain("Nouveau texte.");
    expect(String(r["bodyHtml"])).not.toContain("/fr/appel");
  });

  it("ne pose JAMAIS le marqueur du fact-check Claude", () => {
    const r = sortieDepotApresRelecture(sortie, contenu(), sujet);
    expect(MARQUEUR_FACT_CHECK_CLAUDE in r).toBe(false);
  });

  it("relecture 1c : un marqueur de fact-check antérieur est retiré dès que le texte change", () => {
    const r = sortieDepotApresRelecture(
      { ...sortie, factCheckClaudePasse: true },
      contenu(),
      sujet,
    );
    expect("factCheckClaudePasse" in r).toBe(false);
  });

  it("relecture 1c : la section « Sources » de l'auteur n'est pas doublée", () => {
    const faits = [
      {
        enonce: "e",
        valeur: null,
        extrait: "x",
        url: "https://www.insee.fr/z",
        editeur: "Insee",
        datePublication: "2026-01-01",
        confiance: "haute" as const,
        texteReference: false,
      },
    ];
    const c = contenu({
      faits,
      article: {
        ...contenu().article,
        bodyHtml:
          '<h2>Partie</h2><p>t</p><h2>Sources</h2><ul><li><a href="https://www.insee.fr/a">Insee</a></li></ul>',
      },
    });
    const r = sortieDepotApresRelecture(sortie, c, sujet);
    expect((String(r["bodyHtml"]).match(/<h2>Sources<\/h2>/g) ?? []).length).toBe(1);
  });

  it("sans réécriture : pas d'écart avant/après ; avec : le texte d'avant est gardé (Q5)", () => {
    const sans = sortieDepotApresRelecture(sortie, contenu(), sujet);
    expect((sans["chaine"] as Record<string, unknown>)["avant"]).toBeUndefined();
    const avec = sortieDepotApresRelecture(sortie, contenu({ reecrituresFaites: 1 }), sujet);
    const c = avec["chaine"] as { voie: string; avant: { bodyHtml: string; directAnswer: string } };
    expect(c.voie).toBe("depot");
    expect(c.avant.bodyHtml).toBe(corps);
    expect(c.avant.directAnswer).toBe("Oui, en grande partie.");
  });

  it("les corrections non appliquées sont listées dans la console", () => {
    const r = sortieDepotApresRelecture(
      sortie,
      contenu({
        correctionsARelire: [
          {
            section: 1,
            probleme: "chiffre sans source",
            attendu: "x",
            demandeePar: "verificateur",
          },
        ],
      }),
      sujet,
    );
    expect((r["chaine"] as { corrections: unknown[] }).corrections).toEqual([
      { section: 1, probleme: "chiffre sans source", attendu: "x", demandeePar: "verificateur" },
    ]);
  });
});
