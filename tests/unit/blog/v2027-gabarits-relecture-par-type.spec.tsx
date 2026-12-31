/** Défauts relevés sur de vraies pages à la relecture des modèles par type d'article. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { preparerComparatif2027 } from "@/app/[locale]/blog/_v2027/gabarits/comparatif";
import { preparerDefinition2027 } from "@/app/[locale]/blog/_v2027/gabarits/definition";
import { preparerFaq2027 } from "@/app/[locale]/blog/_v2027/gabarits/faq";
import { preparerGuide2027 } from "@/app/[locale]/blog/_v2027/gabarits/guide";
import { preparerSelection2027 } from "@/app/[locale]/blog/_v2027/gabarits/selection";
import type { BlocCorps2027 } from "@/app/[locale]/blog/_v2027/gabarits/types";
import { compterMots } from "@/lib/blog/analyse";
import { extrairePremierTableau, marquerOptions } from "@/lib/blog/selection";

const entree = (html: string, titre: string) => ({
  html,
  titre,
  categorySlug: null,
  villeNom: null,
  pageUrl: "https://axion-ia.com/fr/blog/x",
});
const rendu = (blocs: ReadonlyArray<BlocCorps2027>) =>
  blocs.map((b) => (b.type === "html" ? b.html : renderToStaticMarkup(<>{b.noeud}</>))).join("");
const h2 = (t: string, corps = "<p>texte</p>") => `<h2>${t}</h2>${corps}`;

const CHOLET =
  "Investir dans une formation IA pour dirigeants à Cholet est une décision stratégique pour l’entreprise.";
const EQUIPE = "Votre équipe est la première concernée par ce changement.";

describe("définition : jamais une phrase prise au hasard", () => {
  const rendre = (html: string, titre: string) =>
    rendu(preparerDefinition2027(entree(html, titre)).blocs);

  it.each([
    [CHOLET, "Formation IA pour dirigeants à Cholet"],
    [CHOLET, "Pourquoi investir dans une formation IA pour dirigeants à Cholet"],
    [EQUIPE, "Votre équipe et l’IA"],
  ])("« %s » n’est pas encadrée", (phrase, titre) => {
    const premiere = rendre(h2("Le contexte", `<p>${phrase}</p>`), titre);
    expect(premiere).not.toContain("g-def");
    const conclusion = rendre(h2("Le contexte") + h2("Conclusion", `<p>${phrase}</p>`), titre);
    expect(conclusion).not.toContain("g-def");
  });

  const PHRASE = "<p>Un prompt est une consigne écrite donnée à une IA.</p>";

  it("première section, sujet repris du titre et placé en tête : encadrée", () => {
    expect(rendre(h2("Le principe", PHRASE), "Le prompt en PME")).toContain('class="g-def"');
  });

  it.each(["Conclusion", "FAQ", "Cas pratique"])("jamais dans « %s »", (titre) => {
    expect(rendre(h2(titre, PHRASE), "Le prompt en PME")).not.toContain("g-def");
  });

  it("jamais dans la deuxième section, ni si le sujet n’est pas celui du titre", () => {
    expect(rendre(h2("Contexte") + h2("Le principe", PHRASE), "Le prompt")).not.toContain("g-def");
    expect(rendre(h2("Le principe", PHRASE), "Former son équipe")).not.toContain("g-def");
  });

  it("encadré d’environ 60 mots, coupé à une fin de phrase ; le reste demeure", () => {
    const phrase = (n: number) =>
      `La consigne numéro ${n} précise le contexte, le ton, la longueur et le format attendu de la réponse.`;
    const p = `<p>${[1, 2, 3, 4, 5, 6].map(phrase).join(" ")}</p>`;
    const h = rendre(p + h2("Suite"), "Le prompt");
    const boite = /<section class="g-def"[^>]*>[\s\S]*?<p>([\s\S]*?)<\/p><\/section>/.exec(h)?.[1];
    expect(compterMots(boite ?? "")).toBeLessThanOrEqual(65);
    expect(boite?.endsWith("réponse.")).toBe(true);
    for (const n of [1, 2, 3, 4, 5, 6]) expect(h.split(phrase(n))).toHaveLength(2);
  });
});

describe("sélection : seules de vraies options sont numérotées", () => {
  const marquer = (titres: string[]) =>
    marquerOptions(titres.map((t) => h2(t)).join(""), { libelleSur: "sur", bandeau: "" });
  const VRAIES = ["L’assistant", "L’automatisation", "La recherche"];

  it("« Options de formation IA disponibles » : ni pastille ni ItemList", () => {
    const html = [
      "Options de formation IA disponibles",
      "Mesurer l’impact",
      "Études de cas",
      ...VRAIES,
    ]
      .map((t) => h2(t))
      .join("");
    for (const source of [html, html.replace("<h2>Options", "<h2>Les options")]) {
      const s = preparerSelection2027(entree(source, "Formation IA"));
      expect(rendu(s.blocs)).not.toContain("data-option");
      expect(s.jsonLdEnPlus).toEqual([]);
      expect(s.sansPastille).toBe(true);
    }
  });

  it.each([
    "Les coûts à prévoir",
    "Les tarifs",
    "Le prix d’une formation",
    "Les bénéfices pour l’équipe",
    "Les avantages",
    "Mesurer l’impact",
    "Perspectives",
    "Études de cas",
    "Financer sa formation",
    "Prendre contact avec Axion-IA",
    "Les prochaines étapes",
  ])("« %s » n’est pas une option, et l’ItemList suit les options affichées", (titre) => {
    const s = preparerSelection2027(
      entree([...VRAIES, titre].map((t) => h2(t)).join(""), "Quatre outils"),
    );
    expect(rendu(s.blocs).match(/data-option=/g)).toHaveLength(3);
    expect(s.jsonLdEnPlus[0]?.numberOfItems).toBe(3);
  });

  it("moins de trois vraies options : aucune numérotation", () => {
    expect(marquer(["L’assistant", "L’outil", "Les tarifs"]).total).toBe(0);
    expect(marquer(VRAIES).total).toBe(3);
  });

  it("synthèse reconnue sous <p data-aeo='answer'>", () => {
    const r = extrairePremierTableau(
      `<p>a</p><h2 id="t">Le tableau récapitulatif des options</h2><p data-aeo='answer'>Les critères.</p><table></table>`,
    );
    expect(r?.titreRetire).toBe("t");
    expect(r?.reste).toBe("<p>a</p>");
  });
});

describe("comparatif : le tableau ne quitte son texte que si le titre annonce la comparaison", () => {
  const TABLE = "<table><tbody><tr><th>Critère</th><td>Oui</td></tr></tbody></table>";
  const corps = (intertitre: string) =>
    `<p>Intro.</p>${h2(intertitre, `<p>Le tableau applique les mêmes critères.</p>${TABLE}<p>Aucune colonne n’est meilleure que l’autre.</p>`)}`;

  it.each([
    ["Faut-il fixer le prix au m² ou à l’heure ?", "Les critères"],
    ["Organiser ses devis", "Quand choisir chacun"],
  ])("« %s » : pastille, tableau laissé à sa place", (titre, intertitre) => {
    const s = preparerComparatif2027(entree(corps(intertitre), titre));
    const h = rendu(s.blocs);
    expect(s.sansPastille).toBe(false);
    expect(h).not.toContain("cmp-synthese");
    expect(h.indexOf("mêmes critères")).toBeLessThan(h.indexOf("<table"));
    expect(h.indexOf("<table")).toBeLessThan(h.indexOf("Aucune colonne"));
  });
});

describe("FAQ : corps sans <h2>", () => {
  it("la grille suit l’introduction", () => {
    const s = preparerFaq2027({
      ...entree("<p>Introduction du sujet.</p><p>Suite.</p>", "Questions sur l’IA"),
      faqAffichee: ["Par où commencer ?", "Qui relit ?", "Que garder ?"],
    });
    const h = rendu(s.blocs);
    expect(h).toContain('class="g-qs"');
    expect(h.indexOf("Introduction du sujet.")).toBeLessThan(h.indexOf('class="g-qs"'));
  });
});

describe("guide : une liste de questions n’est pas une marche à suivre", () => {
  const liste = "<ol><li>Une.</li><li>Deux.</li><li>Trois.</li></ol>";
  const rendre = (titre: string) =>
    rendu(preparerGuide2027(entree(h2(titre, liste), "Guide")).blocs);

  it("« Les 10 questions à poser » : pas d’étapes", () => {
    expect(rendre("Les 10 questions à poser")).not.toContain("g-et");
    expect(rendre("La démarche")).toContain("g-et");
  });
});

describe("définition : les nouveaux intitulés sont lus par la page", () => {
  it("les nouveaux intitulés sont lus par la page", () => {
    const d = preparerDefinition2027(
      entree(
        "<p>Def.</p>" + h2("Les termes liés à connaître", "<ul><li>Hallucination</li></ul>"),
        "X",
      ),
    );
    expect(rendu(d.blocs)).toContain('class="g-lies"');
  });
});
