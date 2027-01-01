// @vitest-environment jsdom
// Premier jour dans l'espace : le premier champ de « Mes entreprises » remonte, les barres des ancres
// restent cachées tant qu'aucune ancre n'est visée, et aucune durée n'est annoncée.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("./actions-declaration", () => ({
  declarerEntrepriseAction: vi.fn(),
  rechercherEntrepriseDeclarationAction: vi.fn(),
}));

import { AncresDuDepot } from "./_v10/accueil/AncresDuDepot";
import { ACCUEIL } from "./_vues/textes-accueil";
import { DeclarationEntreprise } from "./DeclarationEntreprise";
import { lignesComment } from "./textes-comment";
import { TEXTES_DECLARATION } from "./textes-declaration";

const LIGNES = lignesComment(null, 6, 60);

describe("« Comment ça se passe » replié", () => {
  // Le HTML du serveur : ce que voit une personne sans JavaScript.
  const html = renderToStaticMarkup(
    <DeclarationEntreprise id="i" jeton="j" lignesComment={LIGNES} aideRepliee />,
  );
  const doc = new DOMParser().parseFromString(html, "text/html");

  it("fermé par défaut, ouvrable sans JavaScript, toutes les règles dans la page", () => {
    const details = doc.querySelector("details")!;
    expect(details).not.toBeNull();
    expect(details.hasAttribute("open")).toBe(false);
    expect(details.querySelector("summary")?.textContent).toBe(TEXTES_DECLARATION.commentTitre);
    expect([...details.querySelectorAll("li")].map((li) => li.textContent)).toEqual(
      LIGNES.map((l) => `• ${l}`),
    );
  });

  it("reste au-dessus du formulaire tant qu'aucune entreprise n'est déclarée", () => {
    expect(html.indexOf("<details")).toBeLessThan(html.indexOf("<form"));
  });
});

describe("barres « Déposer mes documents » et « Mon compte bancaire »", () => {
  const css = readFileSync(join(process.cwd(), "src/app/apporteur/espace-apporteur.css"), "utf8");

  it("portent « hidden » et n'apparaissent qu'avec leur ancre", () => {
    const barres = renderToStaticMarkup(<AncresDuDepot base="/x" />);
    for (const ancre of ['id="depot"', 'id="compte"']) expect(barres).toContain(ancre);
    expect(barres.match(/sb-bloc [^"]*\bhidden\b[^"]*\btarget:flex\b/g)).toHaveLength(2);
  });

  it("la feuille ne laisse pas .sb-bloc annuler « hidden », sauf ancre visée", () => {
    expect(css).toMatch(
      /\[data-cadre-v10\] \.sb-bloc\.hidden:not\(:target\),\s*\[data-cadre-v10\] \.sb-bloc\[hidden\] \{\s*display: none;\s*\}/,
    );
  });
});

describe("aucune durée annoncée au premier jour", () => {
  it("ni « minute » ni « minutes » dans le titre et les trois gestes", () => {
    for (const t of [ACCUEIL.jourTitre, ACCUEIL.jour1, ACCUEIL.jour2, ACCUEIL.jour3])
      expect(t).not.toMatch(/minute/i);
    expect(ACCUEIL.jourTitre).toBe("Votre premier jour");
    expect(ACCUEIL.jour1).toBe("1. Lisez votre guide de démarrage");
  });
});
