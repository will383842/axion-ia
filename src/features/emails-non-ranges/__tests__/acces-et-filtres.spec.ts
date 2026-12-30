// @vitest-environment node
/** Règles pures de l'écran « E-mails non rangés » : qui voit quoi, et ce que chaque onglet contient. */
import { describe, expect, it } from "vitest";

import {
  categoriesVisibles,
  conditionJournal,
  lireCategorie,
  peutVoirCategorieReservee,
  peutVoirEmailsNonRanges,
} from "../acces";
import { categoriser } from "../classer";
import { conditionOnglet, lireOnglet, ongletOuvert } from "../onglets";

const OUVERTS = ["super_admin", "admin", "responsable_qualite", "secretaire"];
const FERMES = ["editor", "reader", "inconnu", "", null, undefined];

describe("droits", () => {
  it("l'écran est fermé au lecteur, au rédacteur et à tout rôle inconnu", () => {
    for (const r of OUVERTS) expect(peutVoirEmailsNonRanges(r), String(r)).toBe(true);
    for (const r of FERMES) expect(peutVoirEmailsNonRanges(r), String(r)).toBe(false);
  });

  it("la catégorie réservée : super_admin et admin seulement", () => {
    expect(["super_admin", "admin"].every(peutVoirCategorieReservee)).toBe(true);
    for (const r of ["responsable_qualite", "secretaire", ...FERMES]) {
      expect(peutVoirCategorieReservee(r), String(r)).toBe(false);
    }
  });

  it.each(["dpo", "handicap", "accessibilite"])(
    "un message à %s@ : visible de super_admin et admin seulement",
    (boite) => {
      const { categorie } = categoriser(
        {
          fromAddress: "alice@exemple-fictif.fr",
          subject: "Bonjour",
          summary: "Un message simple.",
          toAddress: `${boite}@axion-ia.com`,
        },
        null,
      );
      for (const r of ["super_admin", "admin"]) expect(categoriesVisibles(r)).toContain(categorie);
      for (const r of ["responsable_qualite", "secretaire", ...FERMES]) {
        expect(categoriesVisibles(r), String(r)).not.toContain(categorie);
      }
    },
  );

  it("filtre : une catégorie réservée ou inconnue dans l'adresse est ignorée", () => {
    expect(categoriesVisibles("secretaire")).not.toContain("dpo-handicap");
    expect(categoriesVisibles("admin")).toContain("dpo-handicap");
    expect(categoriesVisibles("reader")).toEqual([]);
    expect(lireCategorie("dpo-handicap", "secretaire")).toBeNull();
    expect(lireCategorie("dpo-handicap", "admin")).toBe("dpo-handicap");
    expect(lireCategorie("n'importe quoi", "admin")).toBeNull();
  });
});

describe("onglets", () => {
  it("un message repris arrive dans l'onglet de son dossier", () => {
    expect(ongletOuvert("reception")).toBe("a-traiter");
    expect(ongletOuvert("spam")).toBe("spam");
  });
  it("aucun onglet ne montre une ligne mise à l'écart ; adresse inconnue = à traiter", () => {
    for (const o of ["a-traiter", "traites", "ranges", "spam"] as const) {
      expect(conditionOnglet(o)).toMatchObject({ ecarteLe: null });
      expect(lireOnglet(o)).toBe(o);
    }
    expect(lireOnglet("autre")).toBe("a-traiter");
    expect(lireOnglet(undefined)).toBe("a-traiter");
  });
  it("le spam ne se mélange pas aux messages à traiter", () => {
    expect(conditionOnglet("a-traiter")).toMatchObject({ dossier: "reception", traiteLe: null });
    expect(conditionOnglet("spam")).toMatchObject({ dossier: "spam", traiteLe: null });
  });
});

describe("journal d'activité", () => {
  it("les traces de l'écran : lues par super_admin et admin seulement", () => {
    for (const r of ["super_admin", "admin"]) expect(conditionJournal(r)).toEqual({});
    for (const r of ["responsable_qualite", "secretaire", ...FERMES]) {
      expect(conditionJournal(r), String(r)).toEqual({
        OR: [{ targetType: null }, { targetType: { not: "EmailNonRange" } }],
      });
    }
  });
});
