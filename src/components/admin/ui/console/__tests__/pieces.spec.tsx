import { Check, Trophy } from "lucide-react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  Anciennete,
  Anneau,
  Avatar,
  Bandeau,
  Chemin,
  Couples,
  EtatChargement,
  EtatErreur,
  EtatVide,
  FeuilleDate,
  Histogramme,
  Ligne,
  ListeLignes,
  PeauConsole,
  PileAvatars,
  Segments,
  initiales,
} from "../index";

const rendre = renderToStaticMarkup;

describe("pièces communes du nouveau dessin de la console", () => {
  it("initiales : premier et dernier mot, sans les articles", () => {
    expect(initiales("Boulangerie des Tilleuls")).toBe("BT");
    expect(initiales("Élodie Perrin")).toBe("ÉP");
    expect(initiales("Optique")).toBe("O");
    expect(initiales("")).toBe("");
  });

  it("avatar : nom lu, personne ronde, entreprise carrée, alerte ambre dans la pile", () => {
    expect(rendre(<Avatar nom="Camille Roux" />)).toContain('aria-label="Camille Roux"');
    expect(rendre(<Avatar nom="Camille Roux" />)).toContain("rounded-full");
    expect(rendre(<Avatar nom="Garage Mercier" entreprise />)).toContain("rounded-[28%]");
    const pile = rendre(
      <PileAvatars noms={["Nadia Benali", "Camille Roux"]} alerte="Nadia Benali" />,
    );
    expect(pile.match(/ring-\[color:var\(--cd-ambre\)\]/g)).toHaveLength(1);
  });

  it("ancienneté : dans le délai en ambre, au-delà en retard, dit en clair", () => {
    const html = rendre(<Anciennete jours={5} delai={3} />);
    expect(html.match(/data-case="delai"/g)).toHaveLength(3);
    expect(html.match(/data-case="retard"/g)).toHaveLength(2);
    expect(html.match(/data-case="vide"/g)).toHaveLength(2);
    expect(html).toContain("Attend depuis 5 jours, 2 de trop");
    expect(rendre(<Anciennete jours={1} />)).toContain("Attend depuis 1 jour<");
  });

  it("chemin : l'étape en cours est marquée et chaque état est dit", () => {
    const html = rendre(
      <Chemin
        nom="Son parcours"
        etapes={[
          { mot: "Contrat", etat: "fait" },
          { mot: "Virement", etat: "ici", icone: Trophy },
          { mot: "Relevé", etat: "avenir" },
        ]}
      />,
    );
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
    expect(html).toContain("(fait)");
    expect(html).toContain("(en cours)");
    expect(html).toContain("(à venir)");
  });

  it("anneau : rien de tracé à zéro, jamais plus d'un tour, total nul sans division", () => {
    expect(
      rendre(
        <Anneau valeur={0} max={3} dit="x">
          0/3
        </Anneau>,
      ),
    ).not.toContain("strokeDasharray");
    expect(
      rendre(
        <Anneau valeur={0} max={3} dit="x">
          0/3
        </Anneau>,
      ),
    ).not.toContain("stroke-dasharray");
    const plein = rendre(
      <Anneau valeur={9} max={3} dit="x">
        9
      </Anneau>,
    );
    const [a, b] = /stroke-dasharray="([\d.]+) ([\d.]+)"/.exec(plein)!.slice(1);
    expect(a).toBe(b);
    expect(
      rendre(
        <Anneau valeur={1} max={0} dit="x">
          -
        </Anneau>,
      ),
    ).not.toContain("NaN");
  });

  it("histogramme : valeurs écrites par l'appelant et dites en clair", () => {
    const html = rendre(
      <Histogramme
        dit="Versé par mois"
        points={[
          { libelle: "nov.", valeur: 10 },
          { libelle: "déc.", valeur: 0 },
        ]}
        format={(v) => `${v} unités`}
        courant="déc."
      />,
    );
    expect(html).toContain("Versé par mois : nov. 10 unités, déc. 0 unités");
  });

  it("segments, feuille de date, listes, bandeau, états", () => {
    const seg = rendre(<Segments valeur={2} total={5} dit="2 sur 5" />);
    expect(seg.match(/data-rempli="oui"/g)).toHaveLength(2);
    expect(rendre(<FeuilleDate mois="janv." jour={22} dit="Avant le 22 janvier" />)).toContain(
      'aria-label="Avant le 22 janvier"',
    );
    const liste = rendre(
      <ListeLignes>
        <Ligne titre="Avec lien" href="/x" />
        <Ligne titre="Sans geste" />
      </ListeLignes>,
    );
    expect(liste).toContain('href="/x"');
    expect(liste.match(/<li>/g)).toHaveLength(2);
    expect(rendre(<Couples couples={[["Pour", "Lina"]]} />)).toContain("<dt");
    expect(rendre(<Bandeau icone={Check} titre="Fait" ton="ok" annonce="status" />)).toContain(
      'role="status"',
    );
    expect(rendre(<EtatChargement />)).toContain('aria-label="Chargement"');
    expect(rendre(<EtatVide icone={Check} mot="Rien à faire" />)).toContain('role="status"');
    expect(rendre(<EtatErreur />)).toContain('role="alert"');
  });

  it("la peau garde les classes reçues et ajoute la sienne", () => {
    expect(rendre(<PeauConsole className="a b">x</PeauConsole>)).toBe(
      '<div class="a b console-dessin">x</div>',
    );
  });
});
