/** Relevés de la console : libellés (état et mois nommés) et montants inchangés. Montants fictifs. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CartesRelevesV10 } from "@/components/admin/apporteurs/v10/argent/CartesRelevesV10";
import type {
  CartesStatistiques,
  PointMois,
} from "@/features/apporteurs-reseau/releve-mensuel/statistiques";
import {
  calculerReleve,
  totauxDenormalises,
} from "@/features/apporteurs-reseau/releve-mensuel/calcul";
import type { CommissionLue } from "@/features/apporteurs-reseau/releve-mensuel/types";
import { CartesReleves } from "../CartesReleves";
import { deMois } from "../format";
import { notesCartes } from "../libelles";
import { SerieDouzeMois } from "../SerieDouzeMois";

/** Mois préparé : rien de facturé, une somme encore en attente. */
const attente: CartesStatistiques = {
  periode: "2026-11",
  apporteursSignes: 3,
  avecMouvement: 0,
  facturesHtCents: 0,
  viresTtcCents: 0,
  enAttenteHtCents: 1_234,
  cumulAnneeHtCents: 5_600,
  source: "releves",
};
/** Mois vide : aucun relevé préparé, rien trouvé. */
const vide: CartesStatistiques = {
  periode: "2026-11",
  apporteursSignes: 3,
  avecMouvement: null,
  facturesHtCents: 0,
  viresTtcCents: null,
  enAttenteHtCents: null,
  cumulAnneeHtCents: null,
  source: "aucune",
};
/** Mois non préparé, calcul direct : seules les factures sont lues. */
const direct: CartesStatistiques = { ...vide, source: "direct", facturesHtCents: 7_800 };
const point = (periode: string, source: PointMois["source"], cents: number): PointMois => ({
  periode,
  source,
  facturesHtCents: cents,
  avoirsHtCents: 0,
  viresTtcCents: source === "releves" ? 0 : null,
});
const serie = [
  point("2026-09", "direct", 5_600),
  point("2026-10", "aucune", 0),
  point("2026-11", "releves", 0),
];

const texte = (html: string) => html.replace(/&#x27;/g, "'");
const valeursCartes = (html: string) =>
  [...html.matchAll(/text-admin-2xl\)\][^"]*">([^<]*)</g)].map((m) => m[1]);
/** Libellé de la carte → sa note, lue DANS la carte (les deux jeux). */
const notesParCarte = (html: string) =>
  Object.fromEntries(
    [
      ...texte(html).matchAll(
        /<span[^>]*>([^<]*)<\/span>(?:<\/div><div[^>]*>)?<span[^>]*text-admin-2xl[^>]*>[^<]*<\/span>(?:<\/div>)?<span[^>]*>([^<]*)<\/span>/g,
      ),
    ].map((m) => [m[1]!, m[2]!]),
  );
const barres = (html: string) =>
  [...html.matchAll(/<div data-barre[^>]*>/g)].map(([b]) => [
    /aria-label="[^"]*?: ([\d ]+,\d\d €)/.exec(b)?.[1],
    /height:(\d+)%/.exec(b)?.[1],
  ]);

const RENDUS = [
  ["ancienne console", CartesReleves],
  ["console V10", CartesRelevesV10],
] as const;

// Valeurs relevées sur le rendu d'avant la clarification : elles ne doivent pas bouger.
describe("montants rendus identiques avant et après", () => {
  it.each(RENDUS)("cartes, %s", (_, Cartes) => {
    expect(valeursCartes(renderToStaticMarkup(<Cartes cartes={attente} />))).toEqual([
      "3",
      "0,00 €",
      "0,00 €",
      "12,34 €",
      "56,00 €",
    ]);
    expect(valeursCartes(renderToStaticMarkup(<Cartes cartes={vide} />))).toEqual([
      "3",
      "0,00 €",
      "—",
      "—",
      "—",
    ]);
  });
  it("barres : montants et hauteurs", () => {
    expect(barres(renderToStaticMarkup(<SerieDouzeMois points={serie} />))).toEqual([
      ["56,00 €", "100"],
      ["0,00 €", "0"],
      ["0,00 €", "0"],
    ]);
  });
});

describe.each(RENDUS)("libellés des cartes, %s", (_, Cartes) => {
  const rendre = (c: CartesStatistiques) => renderToStaticMarkup(<Cartes cartes={c} />);

  it("mois préparé : chaque note dans sa carte", () => {
    expect(notesParCarte(rendre(attente))).toEqual({
      "Apporteurs signés":
        "Nombre actuel ; 0 avec au moins une ligne (facture ou avoir) en novembre 2026",
      "Facturé HT":
        "Autofactures émises en novembre 2026, avant avoirs (d'après les relevés déjà préparés, hors relevés correctifs)",
      "Viré TTC": "Virements confirmés en novembre 2026",
      "En attente HT":
        "Non viré à fin novembre 2026, quel que soit le mois d'origine, avant avoirs, lignes retenues comprises",
      "Cumul de l'année HT":
        "Facturé moins les avoirs depuis le 1er janvier, pour les apporteurs ayant un relevé en novembre 2026",
    });
  });
  it("calcul direct : valeurs et notes dans les cartes", () => {
    const html = rendre(direct);
    expect(valeursCartes(html)).toEqual(["3", "78,00 €", "—", "—", "—"]);
    const nonCalcule = "Non calculé : relevés de novembre 2026 non préparés";
    expect(notesParCarte(html)).toEqual({
      "Apporteurs signés": "Nombre actuel, pas celui d'un mois",
      "Facturé HT":
        "Autofactures émises en novembre 2026, hors lignes reprises par un avoir (mois non préparé, calcul direct indicatif)",
      "Viré TTC": nonCalcule,
      "En attente HT": nonCalcule,
      "Cumul de l'année HT": nonCalcule,
    });
  });
  it("mois vide d'octobre : élision, aucun faux état", () => {
    const h = texte(rendre({ ...vide, periode: "2026-10" }));
    expect(h).toContain("Non calculé : relevés d'octobre 2026 non préparés");
    expect(h).not.toContain("de octobre");
    expect(h).not.toContain("relevés déjà préparés");
    expect(h).not.toContain("avec au moins une ligne");
  });
});

it("deMois : élision sur les douze mois", () => {
  const rendus = Array.from({ length: 12 }, (_, i) =>
    deMois(`2026-${String(i + 1).padStart(2, "0")}`),
  );
  expect(rendus).toEqual(
    [
      "de janvier",
      "de février",
      "de mars",
      "d'avril",
      "de mai",
      "de juin",
      "de juillet",
      "d'août",
      "de septembre",
      "d'octobre",
      "de novembre",
      "de décembre",
    ].map((m) => `${m} 2026`),
  );
});

it("« En attente HT » : le calcul ne déduit pas l'avoir, et la note le dit", () => {
  const emise = new Date("2026-11-10T10:00:00Z");
  const ligne = (id: string, p: Partial<CommissionLue>): CommissionLue => ({
    id,
    activite: "formation",
    palier: null,
    parrainage: false,
    statut: "due",
    montantCents: 0,
    factureHtCents: null,
    prixPublicHtCents: null,
    entreprise: null,
    factureClientNumero: null,
    factureClientDate: null,
    encaissementIntegralAt: null,
    autofactureNumero: `AF-${id}`,
    autofactureEmiseAt: emise,
    avoirNumero: null,
    autofactureAttenteMotif: null,
    autofactureAttenteDepuis: null,
    litigeDepuis: null,
    verseeAt: null,
    creeAt: emise,
    majAt: emise,
    regleAppliquee: null,
    versionContrat: null,
    ...p,
  });
  const { contenu } = calculerReleve({
    periode: "2026-11",
    preparationAt: new Date("2026-12-02T10:00:00Z"),
    commissions: [
      ligne("retenue", { statut: "retenue", montantCents: 1_000 }),
      // Ligne déjà virée puis reprise par un avoir de 400.
      ligne("reprise", {
        montantCents: 400,
        statut: "versee",
        verseeAt: emise,
        avoirNumero: "AV-1",
      }),
    ],
    pieces: [
      {
        numero: "AV-1",
        genre: "avoir",
        regimeTva: "franchise_293b",
        totalHtCents: -400,
        totalTvaCents: 0,
        totalTtcCents: -400,
        factureRectifiee: "AF-reprise",
        emiseAt: emise,
      },
    ],
  });
  expect(contenu.totaux.avoirHtCents).toBe(400);
  expect(totauxDenormalises(contenu).enAttenteHtCents).toBe(1_000); // ni 600, ni sans la retenue
  expect(notesCartes(attente).enAttente).toContain("avant avoirs, lignes retenues comprises");
});

describe("graphique des douze mois", () => {
  it("nomme le mois et l'état, avec un tableau équivalent", () => {
    const h = texte(renderToStaticMarkup(<SerieDouzeMois points={serie} />));
    expect(h).toContain("Facturé HT : autofactures émises chaque mois.");
    expect(h).toContain("« En attente HT » n'est pas dans ce graphique");
    expect(h).toContain("hors relevés correctifs, avant avoirs");
    expect(h).toContain("hors lignes reprises par un avoir");
    expect(h).toContain("<table");
    for (const l of [
      "septembre 2026 : 56,00 € HT facturés (calcul direct, indicatif)",
      "octobre 2026 : 0,00 € HT facturés (mois non préparé, rien trouvé)",
      "novembre 2026 : 0,00 € HT facturés (relevés déjà préparés, hors correctifs)",
    ]) {
      expect(h).toContain(`aria-label="${l}"`);
    }
    for (const axe of ["09/26", "10/26", "11/26"]) expect(h).toContain(axe);
  });
  it("un mois à zéro n'a pas de trait ; un mois facturé garde sa barre", () => {
    const classes = [
      ...renderToStaticMarkup(<SerieDouzeMois points={serie} />).matchAll(
        /<div data-barre[^>]*class="([^"]*)"/g,
      ),
    ].map((m) => m[1]!.split(" "));
    expect(classes.map((c) => c.includes("min-h-px"))).toEqual([true, false, false]);
    expect(classes.every((c) => c.includes("rounded-t"))).toBe(true);
  });
});
