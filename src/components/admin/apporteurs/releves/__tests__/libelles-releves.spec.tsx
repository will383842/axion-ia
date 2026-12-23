/** Relevés de la console : libellés (état et mois nommés) et montants inchangés. Montants fictifs. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { CartesRelevesV10 } from "@/components/admin/apporteurs/v10/argent/CartesRelevesV10";
import {
  lireVueStatistiques,
  type CartesStatistiques,
  type PointMois,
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

/** Base fictive du calcul direct : la somme applique le filtre demandé par la lecture. */
const base = vi.hoisted(() => ({ commissions: [] as Array<Record<string, unknown>> }));
vi.mock("@/lib/prisma", () => {
  type Bornes = { gte: Date; lt: Date };
  type Filtre = {
    avoirNumero: null;
    statut: { not: string };
    OR: [{ autofactureEmiseAt: Bornes }, { autofactureEmiseAt: null; majAt: Bornes }];
  };
  return {
    prisma: {
      releveMensuelApporteur: { groupBy: async () => [] },
      apporteurReseau: { count: async () => 0 },
      commissionApporteur: {
        aggregate: async ({ where }: { where: Filtre }) => ({
          _sum: {
            montantCents: base.commissions
              .filter((c) => {
                // Date d'émission, à défaut date de mise à jour : le `OR` de la lecture.
                const [parEmission, parMaj] = where.OR;
                const emise = (c.autofactureEmiseAt ?? c.majAt) as Date;
                const bornes = c.autofactureEmiseAt ? parEmission.autofactureEmiseAt : parMaj.majAt;
                return (
                  c.autofactureNumero !== null &&
                  (where.avoirNumero !== null || c.avoirNumero === null) &&
                  c.statut !== where.statut.not &&
                  emise >= bornes.gte &&
                  emise < bornes.lt
                );
              })
              .reduce((s, c) => s + (c.montantCents as number), 0),
          },
        }),
      },
      pieceAutofactureApporteur: {
        findMany: async ({ where }: { where: { emiseAt: { gte: Date; lt: Date } } }) => {
          const emise = new Date("2026-11-10T10:00:00Z");
          const dedans = emise >= where.emiseAt.gte && emise < where.emiseAt.lt;
          return dedans ? [{ numero: "AV-1", totalHtCents: -400 }] : [];
        },
      },
    },
  };
});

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
      "Viré TTC": "Virements confirmés en novembre 2026 (hors relevés correctifs)",
      "En attente HT":
        "Facturé non viré ou en attente d'autofacture à fin novembre 2026, quel que soit le mois d'origine, après avoirs imputés, lignes retenues comprises sauf celles annulées par un avoir (hors relevés correctifs)",
      "Cumul de l'année HT":
        "Facturé moins les avoirs, du 1er janvier à fin novembre 2026, tous apporteurs",
    });
  });
  it("calcul direct : valeurs et notes dans les cartes", () => {
    const html = rendre(direct);
    expect(valeursCartes(html)).toEqual(["3", "78,00 €", "—", "—", "—"]);
    const nonCalcule = "Non calculé : relevés de novembre 2026 non préparés";
    expect(notesParCarte(html)).toEqual({
      "Apporteurs signés": "Nombre actuel, pas celui d'un mois",
      "Facturé HT":
        "Autofactures émises en novembre 2026, avant avoirs (mois non préparé, calcul direct indicatif)",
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

it("« En attente HT » : reprise imputée déduite, ligne neutralisée exclue, ligne retenue comptée", () => {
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
  const avoir = (numero: string, ht: number) => ({
    numero,
    genre: "avoir",
    regimeTva: "franchise_293b" as const,
    totalHtCents: -ht,
    totalTvaCents: 0,
    totalTtcCents: -ht,
    factureRectifiee: null,
    emiseAt: emise,
  });
  const { contenu } = calculerReleve({
    periode: "2026-11",
    preparationAt: new Date("2026-12-02T10:00:00Z"),
    commissions: [
      // Retenue sans avoir de neutralisation : reste comptée.
      ligne("retenue", { statut: "retenue", montantCents: 1_000 }),
      // Retenue neutralisée par son avoir : exclue.
      ligne("neutralisee", { statut: "retenue", montantCents: 700 }),
      ligne("neutre", {
        activite: "neutralisation",
        palier: "reprise-de:neutralisee",
        montantCents: -700,
        statut: "reprise",
        autofactureNumero: "AF-neutralisee",
        avoirNumero: "AV-2",
        verseeAt: emise,
      }),
      // Ligne due, avec une reprise imputée non soldée : déduite.
      ligne("origine", { montantCents: 900 }),
      ligne("reprise", {
        montantCents: -400,
        statut: "reprise",
        autofactureNumero: "AF-origine",
        avoirNumero: "AV-1",
      }),
    ],
    pieces: [avoir("AV-1", 400), avoir("AV-2", 700)],
  });
  expect(totauxDenormalises(contenu).enAttenteHtCents).toBe(1_500); // 1 000 + 900 - 400
  expect(notesCartes(attente).enAttente).toContain(
    "après avoirs imputés, lignes retenues comprises sauf celles annulées par un avoir",
  );
});

it("calcul direct : la ligne d'origine reprise par un avoir reste comptée, la note le dit", async () => {
  const emiseLe = new Date("2026-11-10T10:00:00Z");
  base.commissions = [
    { montantCents: 400, statut: "versee", avoirNumero: null },
    { montantCents: -400, statut: "reprise", avoirNumero: "AV-1" },
  ].map((c) => ({ ...c, autofactureNumero: "AF-origine", autofactureEmiseAt: emiseLe }));
  const { cartes, serie: points } = await lireVueStatistiques(new Date("2026-12-02T10:00:00Z"));
  expect(cartes.source).toBe("direct");
  expect(cartes.facturesHtCents).toBe(400);
  expect(points.at(-1)).toMatchObject({ facturesHtCents: 400, avoirsHtCents: 400 });
  expect(notesCartes(cartes).factures).toBe(
    "Autofactures émises en novembre 2026, avant avoirs (mois non préparé, calcul direct indicatif)",
  );
});

describe("graphique des douze mois", () => {
  it("nomme le mois et l'état, avec un tableau équivalent", () => {
    const h = texte(renderToStaticMarkup(<SerieDouzeMois points={serie} />));
    expect(h).toContain("Facturé HT : autofactures émises chaque mois, avant avoirs.");
    expect(h).toContain("« En attente HT » n'est pas dans ce graphique");
    expect(h.replace(/\s+/g, " ")).toContain(
      "Facturé HT : autofactures émises chaque mois, avant avoirs. La dernière barre est le mois des cartes. Terracotta : relevés déjà préparés, hors relevés correctifs. Gris : calcul direct, indicatif. « En attente HT » n'est pas dans ce graphique.",
    );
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
