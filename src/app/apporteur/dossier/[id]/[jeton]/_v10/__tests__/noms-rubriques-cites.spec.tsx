// Lot 2-D2 : chaque nom de rubrique cité par un e-mail (ou un document) apporteur existe dans le nouvel espace.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ fiches: true }));

vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-carte-visite", () => ({
  carteVisiteActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur", () => ({
  supportsFichesActifs: () => h.fiches,
}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import type { Onglet } from "../../textes-espace";
import { CadreV10 } from "../CadreV10";
import { TEXTES_AIDE_V10 } from "../textes-v10/aide";
import { TEXTES_COMPTE_V10 } from "../textes-v10/compte";
import { TEXTES_ENTREPRISES } from "../textes-v10/entreprises";
import { TEXTES_PHOTO_V10 } from "../textes-v10/photo";
import { TEXTES_SUPPORTS } from "../textes-v10/supports";

const SRC = path.resolve(process.cwd(), "src");
const GABARITS = path.join(SRC, "lib/email/templates");
const SOURCES = [
  ...readdirSync(GABARITS)
    .filter((f) => /^apporteur-.*\.tsx$/.test(f) && !f.includes(".spec."))
    .map((f) => path.join(GABARITS, f)),
  path.join(SRC, "features/apporteurs-reseau/challenge-affiche.ts"),
  path.join(SRC, "features/apporteurs-reseau/supports/fiches/aide-memoire.ts"),
];

/** « … rubrique « X » », « … à l'onglet « X » », « … dans « X » », et le libellé d'un lien vers « Mes documents ». */
function nomsCites(): string[] {
  const noms = new Set<string>();
  for (const f of SOURCES) {
    const source = readFileSync(f, "utf8")
      .split("\n")
      .filter((l) => !/^\s*(\/\/|\*|\/\*\*)/.test(l))
      .join("\n");
    for (const m of source.matchAll(/(?:rubrique|à l'onglet|dans) « ([^»]+) »/g)) noms.add(m[1]!);
    for (const m of source.matchAll(/ficheLien: "([^"]+)"/g)) noms.add(m[1]!);
  }
  // « Collaborateurs » est une rubrique du SITE public, pas de l'espace.
  noms.delete("Collaborateurs");
  return [...noms].sort();
}

/** Les libellés de menu et de sous-menu que le nouvel espace affiche réellement. */
function libellesDuMenu(): Set<string> {
  const libelles = new Set<string>([
    // Le titre de la rubrique : le menu à 5 entrées la nomme ainsi.
    TEXTES_ENTREPRISES.titre,
    TEXTES_ENTREPRISES.ongletDeclarations,
    TEXTES_ENTREPRISES.ongletDemandes,
  ]);
  for (const actif of ["documents", "commissions"] as Onglet[]) {
    const html = renderToStaticMarkup(
      <CadreV10 actif={actif} base="/b" id="id" jeton="j" prenom="Camille" titre="T">
        <p>c</p>
      </CadreV10>,
    );
    for (const m of html.matchAll(/<a [^>]*>([\s\S]*?)<\/a>/g))
      libelles.add(m[1]!.replace(/<[^>]+>/g, "").trim());
  }
  return libelles;
}

describe("noms des rubriques", () => {
  it("la recherche trouve bien les noms connus", () => {
    expect(nomsCites()).toEqual(
      expect.arrayContaining(["Challenge", "Ma page web", "Mes documents", "Mes entreprises"]),
    );
  });

  for (const fiches of [true, false])
    it(`chaque nom cité existe dans le menu (menu à 5 entrées : ${fiches})`, () => {
      h.fiches = fiches;
      const menu = libellesDuMenu();
      expect(nomsCites().filter((n) => !menu.has(n))).toEqual([]);
    });

  it("titres et renvois du nouvel espace : les mêmes noms", () => {
    expect(TEXTES_COMPTE_V10.titre).toBe("Mes documents");
    expect(TEXTES_SUPPORTS.titre).toBe("Mes supports");
    expect(TEXTES_SUPPORTS.fichesTitre).toBe("Pour mes clients");
    expect(TEXTES_SUPPORTS.pourMoi.titre).toBe("Pour moi");
    const renvois = JSON.stringify([TEXTES_AIDE_V10, TEXTES_PHOTO_V10, TEXTES_COMPTE_V10]);
    expect(renvois).not.toMatch(/Ma page(?! web)/);
    expect(renvois).not.toContain("Dans « Mon compte »");
  });
});
