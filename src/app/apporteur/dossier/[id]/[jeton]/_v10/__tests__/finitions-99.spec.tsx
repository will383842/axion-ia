// Finitions d'accessibilité et de texte : ce qui peut se débrancher sans que rien d'autre ne rougisse.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));
vi.mock("../../actions-declaration", () => ({
  declarerEntrepriseAction: vi.fn(),
  rechercherEntrepriseDeclarationAction: vi.fn(),
}));

import { DeclarationEntreprise } from "../../DeclarationEntreprise";
import { TEXTES_DECLARATION } from "../../textes-declaration";
import { EnTeteSection } from "../blocs/EnTeteSection";

const source = (f: string) => readFileSync(join(__dirname, "../..", f), "utf8");

it("A4 : sans JavaScript, la déclaration dit pourquoi le bouton est inactif", () => {
  const html = renderToStaticMarkup(<DeclarationEntreprise id="a" jeton="j" lignesComment={[]} />);
  expect(/<noscript>[\s\S]*?<\/noscript>/.exec(html)?.[0]).toContain(TEXTES_DECLARATION.sansScript);
});

it("A9 : le titre visible porte l'identifiant que cite `aria-labelledby`", () => {
  expect(renderToStaticMarkup(<EnTeteSection id="t" titre="Titre" />)).toMatch(/<h2 id="t"/);
});

describe("branchements", () => {
  it.each([
    ["A5, barre du bas", "_v10/CadreBase.tsx", "fixed max-[239px]:static"],
    ["A5, en-tête", "_v10/CadreBase.tsx", "sticky top-0 max-[239px]:relative"],
    ["A8, bande", "demandes/appel/FeuilleContact.tsx", "sticky bottom-[calc(-1.25rem-"],
    ["A10, titre du dépôt", "_v10/VueAccueilV10.tsx", '<EnTeteSection id="titre-depot"'],
    ["A11, onglet", "stats/page.tsx", 'espaceV10Pour(id) ? "Mon activité" : "Mes statistiques"'],
    [
      "C4, deux décimales",
      "_v10/VueActiviteV10.tsx",
      "minimumFractionDigits: cents % 100 === 0 ? 0 : 2",
    ],
    [
      "kit, niveau de titre",
      "_v10/VueKitReseauxV10.tsx",
      '<h2 className="sr-only">{T.imagesTitre}</h2>',
    ],
    ["dépôt en attente", "_vues/VueAccueil.tsx", "attenteLisible"],
  ])("%s", (_n, fichier, attendu) => expect(source(fichier)).toContain(attendu));
});
