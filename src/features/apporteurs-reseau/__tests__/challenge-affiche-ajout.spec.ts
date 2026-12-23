// Fiche B6 : les cartes d'un challenge déjà publié se posent une fois, sous contrôle du règlement,
// sans toucher au règlement ni à son empreinte SHA-256.
import { describe, expect, it } from "vitest";

import {
  CARTES_AJOUT_B6,
  DATE_FONCTION_CARTES,
  verifierAjoutCartes,
} from "../challenge-affiche-ajout";
import { afficheCanonique, afficheDepuisBase, type Affiche } from "../challenge-affiche-cartes";
import { modeleAffiche } from "../challenge-affiche";
import { empreinteChallenge, verifierEmpreinteChallenge } from "../challenge-regles";

// L'article 5 du règlement publié de décembre 2026 (extrait) : le délai de 30 jours y est écrit.
const REGLEMENT_DECEMBRE = `Article 5. Versement. La prime est un complément de commission. Elle est vérifiée par Axion IA, puis facturée par autofacture, avec la TVA selon votre régime. Elle est versée par virement au plus tard 30 jours après le paiement intégral de la dixième Journée. Seules comptent les Journées payées en entier par leur client au plus tard le 31 mars 2027.`;

const AVANT = new Date("2026-12-01T09:00:00.000Z");
const base = {
  statut: "publie",
  publieAt: AVANT,
  afficheBrute: null as unknown,
  reglement: REGLEMENT_DECEMBRE,
};

describe("carte ajoutée : le délai de 30 jours est bien dans le règlement de décembre", () => {
  it("accepte la carte « virement sous 30 jours » contre le texte publié", () => {
    const r = verifierAjoutCartes(base);
    expect(r).toEqual({ ok: true, valeur: CARTES_AJOUT_B6 });
  });
  it("refuse si le règlement ne contient pas « 30 jours »", () => {
    const r = verifierAjoutCartes({
      ...base,
      reglement: REGLEMENT_DECEMBRE.replace("30 jours", "quarante-cinq jours"),
    });
    expect(r).toEqual({ ok: false, code: "cartes_reglement" });
  });
});

describe("conditions du geste", () => {
  it("un challenge qui n'est pas publié : refus", () => {
    expect(verifierAjoutCartes({ ...base, statut: "brouillon", publieAt: null })).toEqual({
      ok: false,
      code: "cartes_pas_publie",
    });
    expect(verifierAjoutCartes({ ...base, statut: "archive" }).ok).toBe(false);
  });
  it("publié avec la fonction (après la date en constante) : refus", () => {
    expect(verifierAjoutCartes({ ...base, publieAt: new Date(DATE_FONCTION_CARTES) })).toEqual({
      ok: false,
      code: "cartes_trop_recent",
    });
  });
  it("second appel : l'affiche porte déjà des cartes, refus", () => {
    expect(
      verifierAjoutCartes({
        ...base,
        afficheBrute: { ...CARTES_AJOUT_B6, horsEmpreinte: true },
      }),
    ).toEqual({ ok: false, code: "cartes_deja" });
  });
  it("une colonne `{ cartes: [] }` compte comme vide", () => {
    expect(verifierAjoutCartes({ ...base, afficheBrute: { cartes: [] } }).ok).toBe(true);
  });
});

describe("le règlement et son empreinte ne bougent pas", () => {
  const regle = {
    titre: "Prime exceptionnelle de décembre 2026",
    debutLe: "2026-12-01",
    finLe: "2026-12-31",
    paiementJusquAu: "2027-03-31",
    produit: "journee-ia" as const,
    critere: "facturees_dans_la_periode" as const,
    seuil: 10,
    primeHtCents: 200_000,
    reglement: REGLEMENT_DECEMBRE,
  };
  it("l'empreinte posée à la publication (sans cartes) reste vraie après l'ajout", () => {
    const sha = empreinteChallenge({ ...regle, affiche: null });
    const ajoutee: Affiche = {
      ...CARTES_AJOUT_B6,
      horsEmpreinte: true,
      ajouteesLe: "2026-12-08T10:00:00.000Z",
      ajouteesPar: "adm-1",
    };
    // Lue en base puis revérifiée : mêmes octets, donc même empreinte.
    const lue = afficheDepuisBase(JSON.parse(JSON.stringify(ajoutee)));
    expect(lue?.horsEmpreinte).toBe(true);
    expect(afficheCanonique(lue)).toBeUndefined();
    expect(empreinteChallenge({ ...regle, affiche: lue })).toBe(sha);
    expect(verifierEmpreinteChallenge({ ...regle, affiche: lue, reglementSha256: sha })).toBe(true);
  });
  it("à l'inverse, des cartes posées À la publication entrent dans l'empreinte", () => {
    const sha = empreinteChallenge({ ...regle, affiche: null });
    expect(empreinteChallenge({ ...regle, affiche: CARTES_AJOUT_B6 })).not.toBe(sha);
  });
  it("l'affiche de décembre ainsi complétée montre « Sous 30 jours »", () => {
    const lue = afficheDepuisBase({ ...CARTES_AJOUT_B6, horsEmpreinte: true });
    const m = modeleAffiche({
      titre: "Prime exceptionnelle de décembre 2026",
      produit: "journee-ia",
      seuil: 10,
      primeHtCents: 200_000,
      debutLe: "2026-12-01",
      finLe: "2026-12-31",
      paiementJusquAu: "2027-03-31",
      affiche: lue,
    });
    expect(m.etapes[3]!.quand).toBe("Sous 30 jours");
  });
});
