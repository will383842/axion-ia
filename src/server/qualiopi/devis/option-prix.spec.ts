/**
 * Devis à option de prix partenaire + acompte (B1) — logique pure.
 * Données fictives : aucune identité réelle, IBAN de test fictif.
 */
import { describe, it, expect } from "vitest";
import {
  eurosVersCentsStrict,
  optionPrixV1,
  prixRetenu,
  refusPhotoOptionAcompte,
  sha256OptionPrix,
} from "./option-prix";
import { acompteHtCentsDepuisPourcentage } from "@/server/qualiopi/financements/facture-libre-pur";
import {
  photoDevis,
  lirePhotoDevis,
  type PhotoDevis,
} from "@/server/qualiopi/documents/signature/photo-devis";

const IBAN_TEST = "FR7630006000011234567890189";

const option = {
  v: 1 as const,
  libelle: "Offre partenaire",
  ligneIndex: 0,
  prixUnitaireRemiseHtCents: 99_000,
  engagements: ["Trois entretiens rapides", "Un article invité"],
  atouts: [],
};

const photo = (extra: Partial<PhotoDevis> = {}): PhotoDevis => ({
  lignes: [{ designation: "Journée IA", quantite: 1, prixUnitaireHtCents: 149_000 }],
  regimeTva: "assujetti",
  tauxTvaStandardPercent: 20,
  ...extra,
});

describe("optionPrixV1", () => {
  it("accepte une option valide", () => {
    expect(optionPrixV1.safeParse(option).success).toBe(true);
  });
  it("refuse engagements vides, > 6, atouts > 8, prix nul", () => {
    expect(optionPrixV1.safeParse({ ...option, engagements: [] }).success).toBe(false);
    expect(optionPrixV1.safeParse({ ...option, engagements: Array(7).fill("x") }).success).toBe(
      false,
    );
    expect(optionPrixV1.safeParse({ ...option, atouts: Array(9).fill("x") }).success).toBe(false);
    expect(optionPrixV1.safeParse({ ...option, prixUnitaireRemiseHtCents: 0 }).success).toBe(false);
  });
});

describe("prixRetenu", () => {
  it("1490 → 990 HT : TTC 1188,00 contre 1788,00", () => {
    const sans = prixRetenu(photo({ optionPrix: option }), false);
    const avec = prixRetenu(photo({ optionPrix: option }), true);
    if ("erreur" in sans || "erreur" in avec) throw new Error("refus inattendu");
    expect(sans.totaux.totalHtCents).toBe(149_000);
    expect(sans.totaux.totalTtcCents).toBe(178_800);
    expect(avec.totaux.totalHtCents).toBe(99_000);
    expect(avec.totaux.totalTtcCents).toBe(118_800);
    expect(avec.lignes[0]?.prixUnitaireHtCents).toBe(99_000);
  });
  it("acompte 40 % : 396,00 HT / 475,20 TTC sur 990 ; 596,00 / 715,20 sur 1490", () => {
    const p = photo({ optionPrix: option, acompte: { pct: 40, delaiJours: 8 } });
    const a = prixRetenu(p, true);
    const b = prixRetenu(p, false);
    if ("erreur" in a || "erreur" in b) throw new Error("refus inattendu");
    expect(a.acompte).toEqual({ htCents: 39_600, tvaCents: 7_920, ttcCents: 47_520 });
    expect(b.acompte).toEqual({ htCents: 59_600, tvaCents: 11_920, ttcCents: 71_520 });
  });
  it("acompte 30 % sur 990 : 356,40 TTC", () => {
    const r = prixRetenu(photo({ optionPrix: option, acompte: { pct: 30, delaiJours: 8 } }), true);
    if ("erreur" in r) throw new Error("refus inattendu");
    expect(r.acompte?.ttcCents).toBe(35_640);
  });
  it("sans acompte : acompte nul", () => {
    const r = prixRetenu(photo(), false);
    if ("erreur" in r) throw new Error("refus inattendu");
    expect(r.acompte).toBeNull();
  });
  it("égalité au centime avec la formule extraite du Hub", () => {
    for (const total of [99_000, 149_000, 12_345, 1]) {
      for (const pct of [1, 30, 33, 40, 90]) {
        const p = photo({
          lignes: [{ designation: "x", quantite: 1, prixUnitaireHtCents: total }],
          acompte: { pct, delaiJours: 8 },
        });
        const r = prixRetenu(p, false);
        if ("erreur" in r) throw new Error("refus inattendu");
        expect(r.acompte?.htCents).toBe(acompteHtCentsDepuisPourcentage(total, pct));
        expect(r.acompte?.htCents).toBe(Math.round((total * pct) / 100));
      }
    }
  });
  it("refuse remise >= prix d'origine, ligne hors limites, quantité != 1", () => {
    expect(
      "erreur" in
        prixRetenu(photo({ optionPrix: { ...option, prixUnitaireRemiseHtCents: 149_000 } }), true),
    ).toBe(true);
    expect(
      "erreur" in
        prixRetenu(photo({ optionPrix: { ...option, prixUnitaireRemiseHtCents: 150_000 } }), true),
    ).toBe(true);
    expect("erreur" in prixRetenu(photo({ optionPrix: { ...option, ligneIndex: 3 } }), true)).toBe(
      true,
    );
    const q2 = photo({
      lignes: [{ designation: "x", quantite: 2, prixUnitaireHtCents: 149_000 }],
      optionPrix: option,
    });
    expect("erreur" in prixRetenu(q2, true)).toBe(true);
  });
});

describe("sha256OptionPrix", () => {
  it("stable, hex 64, change avec le prix", () => {
    const a = sha256OptionPrix(option);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(sha256OptionPrix({ ...option })).toBe(a);
    expect(sha256OptionPrix({ ...option, prixUnitaireRemiseHtCents: 98_000 })).not.toBe(a);
  });
});

describe("photo : champs facultatifs", () => {
  it("une ancienne photo est relue à l'identique", () => {
    const ancienne = {
      lignes: [{ designation: "x", quantite: 1, prixUnitaireHtCents: 100 }],
      regimeTva: "assujetti",
    };
    expect(photoDevis.parse(ancienne)).toEqual(ancienne);
  });
  it("lit option, acompte et rib", () => {
    const lu = photoDevis.parse({
      ...photo(),
      optionPrix: option,
      acompte: { pct: 40, delaiJours: 8 },
      rib: { iban: IBAN_TEST, bic: "AGRIFRPP", titulaire: "Titulaire test" },
    });
    expect(lu.acompte?.pct).toBe(40);
    expect(lu.rib?.iban).toBe(IBAN_TEST);
    expect(lirePhotoDevis).toBeTypeOf("function");
  });
});

describe("refusPhotoOptionAcompte (garde d'envoi provisoire)", () => {
  const rib = { iban: IBAN_TEST, bic: "AGRIFRPP", titulaire: "Titulaire test" };
  it("rien à refuser pour un devis ordinaire", () => {
    expect(refusPhotoOptionAcompte({})).toBeNull();
  });
  it("acompte sans RIB refusé", () => {
    expect(refusPhotoOptionAcompte({ acompte: { pct: 40, delaiJours: 8 } })).toBe(
      "Renseignez l'IBAN et le BIC dans Société > Identité avant d'envoyer un devis avec acompte",
    );
  });
  it("acompte avec RIB accepté", () => {
    expect(refusPhotoOptionAcompte({ acompte: { pct: 40, delaiJours: 8 }, rib })).toBeNull();
  });
  it("option refusée tant que la mise en ligne client n'est pas faite", () => {
    expect(refusPhotoOptionAcompte({ optionPrix: option, rib })).toBe(
      "Offre à option : disponible à la prochaine mise en ligne",
    );
  });
});

describe("eurosVersCentsStrict", () => {
  it("convertit 990 et 990,5", () => {
    expect(eurosVersCentsStrict(990)).toBe(99_000);
    expect(eurosVersCentsStrict(990.5)).toBe(99_050);
    expect(eurosVersCentsStrict(0.1 + 0.2)).toBe(30);
  });
  it("refuse les fractions de centime et les valeurs invalides", () => {
    expect(eurosVersCentsStrict(990.005)).toBeNull();
    expect(eurosVersCentsStrict(0)).toBeNull();
    expect(eurosVersCentsStrict(-5)).toBeNull();
    expect(eurosVersCentsStrict(Number.NaN)).toBeNull();
  });
});
