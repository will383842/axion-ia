// DS-8 (E-05c) : « La grille » du nouveau design. Aucun montant écrit dans la vue : tout vient de
// `grilleDeReference()`, comme l'ancienne page.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import { grilleDeReference } from "@/features/apporteurs-reseau/grille-reference";

import type { ContexteEspace } from "../../_vues/contexte";
import { VueGrilleV10 } from "../VueGrilleV10";
import { ID, JETON } from "./commissions-jeux";

const BASE = `/apporteur/dossier/${ID}/${JETON}`;
const APPORTEUR: ContexteEspace = { mode: "apporteur", id: ID, jeton: JETON, base: BASE };
const CONSOLE: ContexteEspace = {
  mode: "console",
  id: ID,
  base: "/fr/console/apporteurs/x/espace",
};
const rendre = (o: { contexte?: ContexteEspace; sousContrat?: boolean } = {}) =>
  renderToStaticMarkup(
    <VueGrilleV10
      dossier={{ id: ID, prenom: "Marie" }}
      contexte={o.contexte ?? APPORTEUR}
      sousContrat={o.sousContrat ?? true}
    />,
  );
const texte = (h: string) =>
  h
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

beforeEach(() => {
  process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
  process.env.APPORTEUR_SUPPORTS_FICHES_ENABLED = "true";
  delete process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED;
});
afterEach(() => {
  delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
  delete process.env.APPORTEUR_SUPPORTS_FICHES_ENABLED;
});

describe("les valeurs sont celles de la grille de référence", () => {
  it("chaque cellule de chaque ligne est rendue, en cartes ET en tableau", () => {
    const h = rendre();
    const cartes = h.slice(h.indexOf("data-grille-cartes"), h.indexOf("data-grille-tableau"));
    const tableau = h.slice(h.indexOf("data-grille-tableau"));
    const n = grilleDeReference().reduce((s, t) => s + t.lignes.length, 0);
    expect(n).toBeGreaterThan(10);
    for (const t of grilleDeReference())
      for (const l of t.lignes)
        for (const c of l.cellules) {
          expect(texte(cartes)).toContain(c);
          expect(texte(tableau)).toContain(c);
        }
  });

  it("« Commission par prestation » en cartes sous 768 px, tableau au-dessus", () => {
    const h = rendre();
    expect(texte(h)).toContain("Commission par prestation");
    expect(h).toMatch(/data-grille-cartes[^>]*class="[^"]*md:hidden/);
    expect(h).toMatch(/data-grille-tableau[^>]*class="[^"]*hidden[^"]*md:grid/);
  });

  it("chaque section porte min-w-0 (pas de débordement à 390 px)", () => {
    for (const s of rendre().match(/<section\b[^>]*>/g) ?? []) expect(s).toContain("min-w-0");
  });

  it("aucune valeur numérique en dur dans la vue (la source est lue)", () => {
    const src = readFileSync(join(__dirname, "..", "VueGrilleV10.tsx"), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "")
      .replace(/^import .*$/gm, "")
      .replace(/className=(?:"[^"]*"|\{`[^`]*`\}|\{"[^"]*"\})/g, "")
      .replace(/const [A-Z_]+ =\s*\n?\s*"[^"]*";/g, "");
    expect(src).not.toMatch(/€|\d\s?%|\d{3}/);
    const aValeurs = readFileSync(join(__dirname, "..", "textes-v10", "commissions.ts"), "utf8");
    expect(aValeurs).not.toMatch(/\d[\d\s]*\s?€/);
  });
});

describe("liens, cadre et console", () => {
  it("« Télécharger la fiche des commissions » mène à la route existante", () => {
    const h = rendre();
    expect(texte(h)).toContain("Télécharger la fiche des commissions");
    expect(h).toContain(`href="${BASE}/fiche-commissions?dl=1"`);
  });

  it("l'onglet actif est Grille et l'entrée du menu est Mes commissions (pas Mon compte)", () => {
    const h = rendre();
    expect(h).toMatch(/aria-current="page"[^>]*>Grille</);
    expect(texte(h)).not.toContain("← Retour à mon espace");
  });

  it("console : aucun lien de fiche, aucun jeton, aucun formulaire", () => {
    const h = rendre({ contexte: CONSOLE });
    expect(h).not.toContain("fiche-commissions");
    expect(h).not.toContain(JETON);
    expect(h).not.toContain("<form");
    expect(texte(h)).toContain("Commission par prestation");
  });

  it("sans contrat signé : la coquille simple, avec un lien vers l'espace", () => {
    const h = rendre({ sousContrat: false });
    expect(texte(h)).toContain("Commission par prestation");
    expect(h).toContain(`href="${BASE}"`);
  });

  it("aucun mot interdit", () => {
    const t = texte(rendre());
    expect(t).not.toMatch(
      /Grenoble|depuis 2023|Aucun gain garanti|il vous reste|!|Prime du mois|Axion-IA(?!\.com)/i,
    );
  });
});

describe("les règles affichées sont en mots simples", () => {
  it("ni « prorata » ni repère d'annexe (« A1.5 »), et le coaching dit depuis quel contrat", () => {
    const t = texte(rendre());
    expect(t).not.toMatch(/prorata|\bA1\.\d/i);
    expect(t).toContain("(coaching), à la séance ou à la journée, à partir du contrat 2.8");
    expect(t).toContain("Aucune commission sur les conférences à partir du contrat 2.8.");
  });
});
