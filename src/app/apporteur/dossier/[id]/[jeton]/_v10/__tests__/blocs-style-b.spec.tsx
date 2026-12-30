import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BarreEtapes } from "../blocs/BarreEtapes";
import { Bloc } from "../blocs/Bloc";
import { BlocTete } from "../blocs/BlocTete";
import { DateCalendrier } from "../blocs/DateCalendrier";
import { Carnet, Facade, Pieces, Trophee, Vitrine } from "../blocs/dessins";
import { Jauge } from "../blocs/Jauge";
import { Montant } from "../blocs/Montant";
import { Case } from "../blocs/Mosaique";
import { PageDemoStyleB } from "./demo/PageDemoStyleB";

const html = (n: React.ReactElement) => renderToStaticMarkup(n);
const CSS = readFileSync(join(process.cwd(), "src/app/apporteur/espace-apporteur.css"), "utf8");
const STYLE_B = CSS.slice(CSS.lastIndexOf("/*", CSS.indexOf("STYLE B")));

describe("blocs du style B", () => {
  it("Bloc : un lien quand il a une adresse, une section sinon", () => {
    expect(html(<Bloc href="#x">a</Bloc>)).toMatch(/^<a [^>]*href="#x"[^>]*data-fond="blanc"/);
    expect(html(<Bloc fond="vert">a</Bloc>)).toMatch(/^<section [^>]*data-fond="vert"/);
  });

  it("BlocTete : un titre du niveau demandé, l'accent en italique", () => {
    const h = html(<BlocTete titre="Mes" accent="commissions" />);
    expect(h).toContain('data-fond="encre"');
    expect(h).toMatch(/<h1 [^>]*>Mes <em data-accent="">commissions<\/em><\/h1>/);
    expect(html(<BlocTete titre="x" niveau={2} />)).toContain("<h2");
  });

  it("Montant : le texte reçu tel quel, l'unité à côté", () => {
    const h = html(<Montant texte="1 000 €" unite="HT" taille="geant" />);
    expect(h).toContain('data-taille="geant"');
    expect(h.replace(/<[^>]+>/g, "")).toBe("1 000 € HT");
  });

  it("BarreEtapes : une phrase lue, un seul point courant, rang borné", () => {
    const h = html(<BarreEtapes courante={9} icone="coche" libelle="Étape : versée" />);
    expect(h).toContain('role="img"');
    expect(h).toContain('aria-label="Étape : versée"');
    expect(h.match(/data-etat="ici"/g)).toHaveLength(1);
    expect(h.match(/data-etat="fait"/g)).toHaveLength(4);
    expect(html(<BarreEtapes courante={0} icone="coche" libelle="x" />)).not.toContain(
      'data-etat="fait"',
    );
  });

  it("Jauge : arc proportionnel, borné, absent à zéro", () => {
    expect(html(<Jauge valeur={30} max={60} unite="jours" libelle="x" />)).toContain(
      'stroke-dasharray="138 277"',
    );
    expect(html(<Jauge valeur={99} max={60} unite="jours" libelle="x" />)).toContain(
      'stroke-dasharray="276 277"',
    );
    for (const [v, m] of [
      [0, 60],
      [5, 0],
    ] as const) {
      expect(html(<Jauge valeur={v} max={m} unite="jours" libelle="x" />)).not.toContain(
        "sb-jauge-arc",
      );
    }
  });

  it("DateCalendrier : lue dans l'ordre", () => {
    const h = html(<DateCalendrier entete="au plus tard" jour={10} mois="janvier 2027" />);
    expect(h.replace(/<[^>]+>/g, "")).toBe("au plus tard 10 janvier 2027");
  });

  it("dessins : décoratifs, couleurs par jetons seulement", () => {
    const h = html(
      <>
        <Pieces />
        <Trophee />
        <Vitrine />
        <Carnet />
      </>,
    );
    expect(h.match(/<svg/g)).toHaveLength(4);
    expect(h.match(/aria-hidden="true"/g)).toHaveLength(4);
    expect(h).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(/);
    expect(html(<Facade initiales="GP" />)).toContain('aria-hidden="true"');
  });

  it("Case : largeur et moitié au téléphone", () => {
    expect(
      html(
        <Case largeur={5} moitie>
          a
        </Case>,
      ),
    ).toContain('data-largeur="5" data-moitie="true"');
  });

  it("feuille : limitée au nouvel espace, sans couleur en dur", () => {
    expect(STYLE_B.length).toBeGreaterThan(1000);
    const regles = STYLE_B.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(regles).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsl\(/);
    const selecteurs = [...regles.matchAll(/(?:^|[{}])\s*([^{}@;]+?)\s*\{/g)].flatMap((m) =>
      m[1]!.split(/,\s*(?![^()]*\))/),
    );
    expect(selecteurs.filter((s) => !s.startsWith("[data-cadre-v10]"))).toEqual([]);
  });

  it("feuille : une carte claire dans un bloc sombre repart de zéro ; anneau de focus dans la carte", () => {
    // Aucune règle ne vise la jauge ou le chemin À TRAVERS un fond : elle traverserait les cartes imbriquées.
    expect(STYLE_B).not.toMatch(/\[data-fond[^{]*\.sb-(?:trait|point|jauge)/);
    const zero = /\[data-fond\] \{([^}]*)\}/.exec(STYLE_B)?.[1] ?? "";
    for (const v of ["accent", "focus", "fait", "fait-texte", "arc", "piste"])
      expect(zero).toContain(`--sb-${v}:`);
    for (const f of ["encre", "terracotta", "vert"]) {
      const regle = new RegExp(`\\[data-fond="${f}"\\] \\{([^}]*)\\}`).exec(STYLE_B)?.[1] ?? "";
      for (const v of ["focus", "fait", "arc", "piste"]) expect(regle).toContain(`--sb-${v}:`);
    }
    expect(STYLE_B).toMatch(/\.sb-bloc:focus-visible \{\s*outline-offset: -6px/);
    expect(STYLE_B).toMatch(/\.sb-tete h2 em\[data-accent\] \{[^}]*font-variation-settings/);
    expect(STYLE_B.slice(STYLE_B.lastIndexOf("@media"))).toContain(".sb-case[data-moitie]");
  });

  it("la page de démonstration se rend, avec un seul grand montant et un seul h1", () => {
    const h = html(<PageDemoStyleB />);
    expect(h.match(/data-taille="geant"/g)).toHaveLength(1);
    expect(h.match(/<h1/g)).toHaveLength(1);
  });
});
