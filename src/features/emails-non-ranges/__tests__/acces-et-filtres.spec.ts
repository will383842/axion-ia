// @vitest-environment node
/** Règles pures de l'écran « E-mails non rangés » : qui voit quoi, et ce que chaque onglet contient. */
import { describe, expect, it } from "vitest";

import {
  categoriesVisibles,
  lireCategorie,
  peutVoirCategorieReservee,
  peutVoirEmailsNonRanges,
} from "../acces";
import { conditionOnglet, lireOnglet } from "../onglets";
import { lireCompteRendu } from "../compte-rendu";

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

describe("compte rendu du relevé", () => {
  const maintenant = new Date("2026-12-28T10:00:00Z");
  it("absent : aucun passage ; valeur abîmée : illisible, jamais « aucun passage »", () => {
    expect(lireCompteRendu(null, maintenant)).toEqual({ etat: "aucun" });
    expect(lireCompteRendu({ termineLe: "hier" }, maintenant)).toEqual({ etat: "illisible" });
    expect(lireCompteRendu("x", maintenant)).toEqual({ etat: "illisible" });
  });
  it("plus d'une heure : en retard", () => {
    const a = (termineLe: string) => lireCompteRendu({ termineLe }, maintenant);
    expect(a("2026-12-28T09:01:00Z")).toMatchObject({ etat: "lu", enRetard: false });
    expect(a("2026-12-28T08:59:00Z")).toMatchObject({ etat: "lu", enRetard: true });
  });
  it("exclusions regroupées par raison connue ; les autres ne se perdent pas", () => {
    expect(
      lireCompteRendu(
        {
          termineLe: "2026-12-28T09:50:00Z",
          exclus30Jours: { newsletter: 4, robot: 2, "raison-future": 3, "code-connexion": 0 },
          spamNonGarde30Jours: 7,
          curseurBloque: true,
          spamIncomplet: true,
        },
        maintenant,
      ),
    ).toMatchObject({
      curseurBloque: true,
      spamIncomplet: true,
      spamNonGarde: 7,
      totalExclus: 9,
      exclus: [
        { libelle: "Lettres d'information", nombre: 4 },
        { libelle: "Messages automatiques", nombre: 2 },
        { libelle: "Autre raison", nombre: 3 },
      ],
    });
  });
});
