/** Pilotage au nouveau dessin : mêmes chiffres, mêmes droits, rien de perdu. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { VuePilotage } from "@/features/apporteurs-reseau/console/pilotage/lecture";
import { lirePeriodePilotage } from "@/features/apporteurs-reseau/console/pilotage/periode";

import { adresseDuMois, moisEntier, PilotageDessin } from "../_dessin/PilotageDessin";

const periode = lirePeriodePilotage({}, new Date("2026-12-20T12:00:00Z"));
const peu = { cas: 1, valeur: null };

const vue: VuePilotage = {
  recrutement: {
    candidats: 14,
    visiosReservees: 9,
    visiosTenues: 7,
    visiosAnnulees: 1,
    visiosAbsentes: 1,
    contratsEnvoyes: 5,
    contratsSignes: 4,
    contratsContresignes: 3,
  },
  activite: {
    actifs: 1,
    ventesHtCents: 12_300,
    premiersCa: 1,
    delaiJours: peu,
    venteMoyenneHtCents: peu,
    verseCents: -500,
    verseMoyenCents: peu,
  },
  courbe: [{ cle: "2026-12", libelle: "déc.", cents: 0 }],
  cohortes: [{ mois: "2026-08", effectif: 4, points: [{ rang: 1, etat: "masque" }] }],
  incoherences: [
    {
      regle: "versee-sans-autofacture",
      libelle: "Commission versée sans autofacture",
      nombre: 2,
      fiches: [{ id: "abc", nom: "Nom Fictif" }],
    },
  ],
};

const rendre = (v: VuePilotage = vue, avecNoms = true) =>
  renderToStaticMarkup(
    <PilotageDessin vue={v} periode={periode} avecNoms={avecNoms} fiches="/fr/p/apporteurs" />,
  );

describe("pilotage au nouveau dessin", () => {
  it("chiffres, définitions, « trop peu de cas », cohortes masquées", () => {
    const html = rendre();
    expect(html).toContain("Décembre 2026");
    expect(html).toContain("Apporteurs actifs");
    expect(html).toContain("Au moins 1 € de vente");
    expect(html).toContain("Trop peu de cas pour conclure");
    expect(html).toContain("moins 5");
    expect(html).toContain("août 2026 (4");
    expect(html).toContain('aria-label="taux masqué"');
    expect(html).toContain("2 écarts");
  });

  it("rôle qui ouvre les fiches : nom, lien et export", () => {
    const html = rendre();
    expect(html).toContain('href="/fr/p/apporteurs/abc"');
    expect(html).toContain("pilotage/export?periode=mois");
  });

  it("lecteur ou rédacteur : pas d'export, et le dit", () => {
    const html = rendre(
      { ...vue, incoherences: [{ ...vue.incoherences![0]!, fiches: [] }] },
      false,
    );
    expect(html).not.toContain("pilotage/export");
    expect(html).not.toContain("Nom Fictif");
    expect(html).toContain("Des nombres seulement, aucun nom.");
  });

  it("lecture en panne : « non mesuré », jamais un zéro", () => {
    const html = rendre({
      recrutement: null,
      activite: null,
      courbe: null,
      cohortes: null,
      incoherences: null,
    });
    expect(html).toContain("non mesuré");
    expect(html).not.toContain("Aucun écart");
  });

  it("mois précédent et suivant, seulement sur un mois entier", () => {
    expect(moisEntier({ du: "2026-12-01", au: "2026-12-31" })).toBe("2026-12");
    expect(moisEntier({ du: "2026-12-07", au: "2026-12-13" })).toBeNull();
    expect(adresseDuMois("2027-01", -1)).toBe("?periode=libre&du=2026-12-01&au=2026-12-31");
    expect(adresseDuMois("2027-01", 1)).toBe("?periode=libre&du=2027-02-01&au=2027-02-28");
  });
});
