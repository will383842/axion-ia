/** Détails d'affichage : croix et coches, espaces insécables, mots qu'une fin de ligne ne coupe pas. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Bloc, type Contexte } from "../blocs/Bloc";
import { Coches } from "../blocs/Coches";
import { Titre } from "../blocs/Titre";
import { Scene } from "../illustrations/Scenes";

const croix = (html: string) => html.split('data-signe="croix"').length - 1;

describe("coches et croix", () => {
  const points = ["Possible : lire", "Possible : noter", "Impossible : signer"];
  it("sans rang, aucune croix", () => {
    expect(croix(renderToStaticMarkup(<Coches points={points} />))).toBe(0);
  });
  it("à partir du rang donné, des croix", () => {
    const html = renderToStaticMarkup(<Coches points={points} croixDes={2} />);
    expect(croix(html)).toBe(1);
    expect(html.indexOf("Possible : noter")).toBeLessThan(html.indexOf('data-signe="croix"'));
  });
  it("rang 0 : tous les points portent une croix", () => {
    expect(croix(renderToStaticMarkup(<Coches points={points} croixDes={0} />))).toBe(3);
  });
  it("colonnes : seule la colonne marquée porte des croix", () => {
    const html = renderToStaticMarkup(
      <Bloc
        bloc={{
          type: "colonnes",
          colonnes: [
            { titre: "Demandé", points: ["Un numéro SIREN actif"] },
            { titre: "Pas demandé", points: ["Un diplôme", "Une carte"], croix: true },
          ],
        }}
        ctx={{ page: { slug: "essai", sections: [] }, ouvertes: [] } as unknown as Contexte}
      />,
    );
    expect(croix(html)).toBe(2);
    expect(html.indexOf('data-signe="croix"')).toBeGreaterThan(html.indexOf("Pas demandé"));
  });
});

describe("titres", () => {
  it.each([
    ["Comment devient-il apporteur ?", "devient-il"],
    ["Que fait Axion-IA.com ensuite ?", "Axion-IA.com"],
    ["Que comparer au-delà du contrat ?", "au-delà"],
  ])("« %s » garde « %s » en un seul morceau", (texte, mot) => {
    expect(renderToStaticMarkup(<Titre niveau={2} texte={texte} />)).toContain(
      `<span class="aa-insecable">${mot}</span>`,
    );
  });
  it("l'inversion mise en couleur reste entière aussi", () => {
    expect(
      renderToStaticMarkup(
        <Titre niveau={1} texte="Comment présente-t-il un client ?" accent="présente-t-il" />,
      ),
    ).toContain('<span class="aa-insecable">présente-t-il</span>');
  });
  it("le trait de feutre passe sous un seul mot, dans le H1 seulement", () => {
    const rendu = (niveau: 1 | 2) =>
      renderToStaticMarkup(
        <Titre
          niveau={niveau}
          texte="Un organisme de formation recommande"
          accent="organisme de formation"
        />,
      );
    expect(rendu(1)).toContain(
      '<em class="aa-acc">organisme de <span class="aa-trait">formation</span></em>',
    );
    expect(rendu(2)).not.toContain("aa-trait");
  });
});

describe("extrait du contrat", () => {
  const ctx = {
    c: { exempleBase: "1 490 €", taux: "15 %", exempleResultat: "223,50 €" },
    page: { slug: "essai", sections: [] },
    ouvertes: [],
  } as unknown as Contexte;
  const extrait = {
    type: "exemple-contrat" as const,
    etiquette: "Article du contrat",
    paragraphes: ["Le texte de l'article."],
  };
  it("montre le calcul par défaut", () => {
    expect(renderToStaticMarkup(<Bloc bloc={extrait} ctx={ctx} />)).toContain("aa-equation");
  });
  it("sans rapport avec le calcul : l'article seul", () => {
    const html = renderToStaticMarkup(<Bloc bloc={{ ...extrait, sansCalcul: true }} ctx={ctx} />);
    expect(html).not.toContain("aa-equation");
    expect(html).toContain("Le texte de l&#x27;article.");
  });
});

describe("scènes des situations", () => {
  it("le dessin nommé dans le contenu l'emporte sur le rang", () => {
    expect(renderToStaticMarkup(<Scene rang={3} dessin="fiche" />)).toContain('data-scene="fiche"');
    expect(renderToStaticMarkup(<Scene rang={3} />)).toContain('data-scene="quai"');
  });
});
