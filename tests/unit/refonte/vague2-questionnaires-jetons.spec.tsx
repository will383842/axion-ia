/**
 * Vague 2, famille « questionnaires et liens à jeton » (refonte 2027) : questionnaire client, arrêt des rappels,
 * confirmation de la lettre. Garde de ce que la passe de qualité ne doit pas défaire : une feuille par page sans
 * couleur écrite, un dessin décoratif par état, une seule action par écran, les formulaires et leurs champs intacts.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/env", () => ({ env: {} }));
vi.mock("@/app/questionnaire/rappels/[id]/[jeton]/actions", () => ({
  arreterRappelsAction: vi.fn(),
}));

import { CorpsConfirmationNewsletter2027 } from "../../../src/app/[locale]/confirmation/newsletter/_v2027/Corps";
import {
  Coquille2027,
  EcranDeFin2027,
  SceneOuverte2027,
} from "../../../src/app/questionnaire/[id]/[jeton]/_v2027/Coquille2027";
import { Rappels2027 } from "../../../src/app/questionnaire/rappels/[id]/[jeton]/_v2027/Rappels2027";

const RACINE = resolve(__dirname, "../../..");
const lire = (f: string) => readFileSync(resolve(RACINE, f), "utf8");
const FEUILLES = ["questionnaire-client", "questionnaire-rappels", "confirmation-newsletter"];

describe("feuilles propres à chaque page", () => {
  it.each(FEUILLES)("%s : aucune couleur écrite, mouvement réduit respecté", (nom) => {
    const css = lire(`public/refonte/pages/${nom}.css`);
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
    expect(css).toContain("prefers-reduced-motion");
    expect(css).toMatch(/var\(--color-/);
  });
});

describe("questionnaire client", () => {
  it("la scène ouverte charge sa feuille et montre le nombre de questions sur la fiche", () => {
    const html = renderToStaticMarkup(
      <Coquille2027>
        <SceneOuverte2027 n={7}>
          <p>contenu</p>
        </SceneOuverte2027>
      </Coquille2027>,
    );
    expect(html).toContain("/refonte/pages/questionnaire-client.css");
    expect(html).toMatch(/<text[^>]*>7<\/text>/);
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"/);
    expect(html).toContain("contenu");
  });

  it("le pied n'offre qu'un lien de courrier : aucun lien sortant ne porte le jeton", () => {
    for (const v of ["merci", "deja", "invalide"] as const) {
      const html = renderToStaticMarkup(
        <Coquille2027>
          <EcranDeFin2027 variante={v} />
        </Coquille2027>,
      );
      const liens = [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!);
      for (const l of liens) expect(l, v).toMatch(/^mailto:/);
    }
  });

  it("merci : aucune action ; déjà envoyé et lien invalide : une seule (nous écrire)", () => {
    const rendu = (v: "merci" | "deja" | "invalide") =>
      renderToStaticMarkup(<EcranDeFin2027 variante={v} />);
    expect(rendu("merci")).not.toMatch(/class="btn/);
    expect(rendu("deja").match(/class="btn/g)).toHaveLength(1);
    expect(rendu("invalide").match(/class="btn/g)).toHaveLength(1);
  });

  it("l'écran d'erreur reste un composant client sans châssis serveur", () => {
    const src = lire("src/app/questionnaire/[id]/[jeton]/error.tsx");
    expect(src).toContain('"use client"');
    expect(src).not.toMatch(/Chassis|pageNouvelle/);
  });
});

describe("arrêt des rappels", () => {
  it("la question : un formulaire, un bouton, la feuille de la page", () => {
    const html = renderToStaticMarkup(
      <Rappels2027 id="ID" jeton="j" essai={false} erreur={null} fait={false} />,
    );
    expect(html).toContain("/refonte/pages/questionnaire-rappels.css");
    expect(html.match(/<form/g)).toHaveLength(1);
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).toContain("Ne plus recevoir de rappel pour ce questionnaire ?");
  });

  it("l'erreur a les couleurs des autres pages (brique et pêche, jamais rose)", () => {
    const css = lire("public/refonte/pages/questionnaire-rappels.css");
    const regle = /\.esp \.qr-err \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(regle).toContain("background: var(--color-terracotta-soft)");
    expect(css).not.toContain("framboise");
  });

  it("une fois fait : plus de formulaire ni de bouton", () => {
    const html = renderToStaticMarkup(<Rappels2027 id="ID" jeton="j" essai fait erreur={null} />);
    expect(html).not.toContain("<form");
    expect(html).not.toContain("<button");
    expect(html).toContain("Votre questionnaire reste accessible avec le lien reçu.");
  });
});

describe("confirmation de la lettre", () => {
  it("à confirmer : une seule action, le formulaire de confirmation", () => {
    const html = renderToStaticMarkup(<CorpsConfirmationNewsletter2027 token="abc" />);
    expect(html).toContain("/refonte/pages/confirmation-newsletter.css");
    expect(html.match(/class="p27-btn/g)).toHaveLength(1);
    expect(html).not.toContain('href="/fr/appel"');
  });

  it("réussi : le bouton du guide vient avant le détail du guide", () => {
    const html = renderToStaticMarkup(<CorpsConfirmationNewsletter2027 statut="ok" />);
    const bouton = html.indexOf("Télécharger le guide (PDF)");
    expect(bouton).toBeGreaterThan(0);
    expect(bouton).toBeLessThan(html.indexOf('id="guide-ia-titre"'));
    expect(html).toMatch(/href="\/imprimes\/[^"]+\.pdf"[^>]*download/);
  });

  it("le dessin change avec l'état, et reste décoratif", () => {
    const a = renderToStaticMarkup(<CorpsConfirmationNewsletter2027 token="abc" />);
    const b = renderToStaticMarkup(<CorpsConfirmationNewsletter2027 statut="ok" />);
    const c = renderToStaticMarkup(<CorpsConfirmationNewsletter2027 statut="internal" />);
    const dessin = (h: string) => h.slice(h.indexOf("<svg"), h.indexOf("</svg>"));
    expect(new Set([dessin(a), dessin(b), dessin(c)]).size).toBe(3);
    for (const h of [a, b, c]) expect(h).toMatch(/<svg class="cnl-ill"[^>]*aria-hidden="true"/);
  });
});
