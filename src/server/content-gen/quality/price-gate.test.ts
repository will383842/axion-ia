// Tests du price-gate SSOT (Sprint Pricing SSOT 2026-05-29, Phase 3).
import { describe, it, expect } from "vitest";
import { AUDIT_TIERS, INTERVENTION_TIERS, JOURNEE_IA_TIER, getTierById } from "@/content/pricing";
import { findNonSsotPrices, passesPriceGate } from "./price-gate";

const journee = JOURNEE_IA_TIER.priceFlat!; // seul prix affichable au public
const flash = getTierById(AUDIT_TIERS, "audit-flash").priceFlat!; // grille interne
const dirigeants = getTierById(INTERVENTION_TIERS, "intervention-dirigeants").priceFlat!; // grille interne

describe("price-gate — findNonSsotPrices", () => {
  it("laisse passer le prix public de la Journée IA", () => {
    expect(findNonSsotPrices(`La Journée IA à ${journee} € HT`)).toEqual([]);
  });

  it("bloque un montant de la grille interne, écrit sans espace", () => {
    expect(findNonSsotPrices(`Audit Flash ${flash} € HT`).map((v) => v.value)).toEqual([flash]);
    expect(findNonSsotPrices(`Coaching ${dirigeants} € HT`).map((v) => v.value)).toEqual([
      dirigeants,
    ]);
  });

  it("laisse passer les tokens {{price:…}} (aucun € littéral)", () => {
    expect(findNonSsotPrices("Audit Flash {{price:audit-flash|flat}} pour démarrer")).toEqual([]);
  });

  it("bloque un montant € absent de la SSOT", () => {
    const v = findNonSsotPrices("Programme coaching 3 500 € HT par mois");
    expect(v).toHaveLength(1);
    expect(v[0]!.value).toBe(3500);
  });

  it("bloque plusieurs montants non-SSOT", () => {
    const v = findNonSsotPrices("de 8 000 € à 80 000 € selon le périmètre");
    expect(v.map((x) => x.value).sort((a, b) => a - b)).toEqual([8000, 80000]);
  });

  it("ignore les montants en $ / USD", () => {
    expect(findNonSsotPrices("budget de 5 000 $ ou 10000 USD")).toEqual([]);
  });

  it("passesPriceGate : vrai si tout est SSOT/token, faux sinon", () => {
    expect(
      passesPriceGate(
        `La Journée IA à ${journee} € HT, coaching {{price:intervention-dirigeants}}`,
      ),
    ).toBe(true);
    expect(passesPriceGate("offre spéciale 1 234 € HT")).toBe(false);
  });
});

const TOLERE = { sanctionsLegalesTolerees: true } as const;

describe("price-gate — sanctions légales tolérées, prix de prestation refusés", () => {
  const tolere = [
    "Amende de 35 M€ ou 7 % du chiffre d'affaires (AI Act).",
    "L'AI Act prévoit des amendes pouvant atteindre 35 M€ ou 7 % du chiffre d'affaires mondial.",
    "Le non-respect des pratiques interdites expose à une amende de 35 000 000 € ou 7 % du chiffre d'affaires mondial (règlement 2024/1689).",
    "Pour les autres manquements, la sanction peut aller jusqu'à 15 M€ ou 3 % du chiffre d'affaires annuel.",
    "<p>Le RGPD plafonne l'amende à 20 M€ ou 4 % du chiffre d'affaires.</p>",
    "Une amende allant jusqu'à 7,5 M€ ou 1 % du chiffre d'affaires pour des informations inexactes.",
  ];
  for (const t of tolere) {
    it(`tolère : ${t.slice(0, 50)}`, () => {
      expect(findNonSsotPrices(t, TOLERE)).toEqual([]);
    });
  }

  const refuse = [
    "Notre audit à 3 500 € HT.",
    "Une amende est un risque réel. Notre formation coûte 3 500 €.",
    "Un budget de 35 M€ pour votre projet.",
    "Tarif de la formation : 4 900 € par personne.",
    // Pièges : sanction et prix dans la même phrase ou la même ligne.
    "L'amende peut atteindre 35 M€ ; notre audit coûte 3 500 €.",
    "L'AI Act prévoit une amende de 35 M€, notre formation à 3 500 € HT vous en protège.",
    "Pour éviter une amende, nos tarifs démarrent à 800 €.",
    "Évitez la sanction : audit de conformité à 2 900 €.",
    "Sanction jusqu'à 35 M€ : l'accompagnement Axion à 3 500 € l'évite.",
    "<li>Amende AI Act : 35 M€</li><li>Prestation Axion : 3 500 €</li>",
    // Contre-exemples de la relecture 1c : un prix de prestation à côté du mot « amende » ou « sanction ».
    "Pour éviter l'amende, comptez 2 900 € pour une mise en conformité.",
    "Se former plutôt que payer une amende : 890 € la session.",
    "Évitez les sanctions avec un pack conformité à 4 900 €.",
    "Évitez l'amende grâce à un diagnostic à 1 200 €.",
    "Contre une sanction, le pack conformité vaut 3 500 €.",
    "Amende évitée, mission à 5 000 €.",
    "Pour éviter une sanction, investissez 3 000 €.",
    "Contre les sanctions, 4 000 € suffisent pour un cadrage.",
    "Sanction : la conformité s'élève à 7 000 €.",
  ];
  for (const t of refuse) {
    it(`refuse le prix : ${t.slice(0, 50)}`, () => {
      const v = findNonSsotPrices(t);
      expect(
        v.some(
          (x) =>
            x.value === 3500 ||
            x.value === 4900 ||
            x.value === 800 ||
            x.value === 2900 ||
            x.value === 35 ||
            x.value === 890 ||
            x.value === 1200 ||
            x.value === 5000 ||
            x.value === 3000 ||
            x.value === 4000 ||
            x.value === 7000,
        ),
      ).toBe(true);
    });
  }

  it("piège : le prix de prestation reste refusé même à côté d'une amende, la sanction seule passe", () => {
    const v = findNonSsotPrices(
      "Une amende de 35 M€ ou 7 % du chiffre d'affaires est possible. Notre audit coûte 3 500 € et évite ce risque.",
      TOLERE,
    );
    expect(v.map((x) => x.value)).toEqual([3500]);
  });

  const refuseMemeToleree = [
    "Pour éviter l'amende, comptez 2 900 € pour une mise en conformité.",
    "Se former plutôt que payer une amende : 890 € la session.",
    "Évitez les sanctions avec un pack conformité à 4 900 €.",
    "Évitez l'amende grâce à un diagnostic à 1 200 €.",
    "Contre une sanction, le pack conformité vaut 3 500 €.",
    "Amende évitée, mission à 5 000 €.",
    "Pour éviter une sanction, investissez 3 000 €.",
    "Contre les sanctions, 4 000 € suffisent pour un cadrage.",
    "Sanction : la conformité s'élève à 7 000 €.",
    // Gros montant mais sans pourcentage du chiffre d'affaires, ou non adjacent au marqueur.
    "L'amende peut atteindre 35 M€.",
    "Une amende de 35 M€ ou 7 % du chiffre d'affaires ; notre pack conformité à 2 000 000 €.",
    "Pour éviter une amende, 2 000 000 € ou 7 % du chiffre d'affaires de mission.",
    "Amende de 500 000 € ou 4 % du chiffre d'affaires.",
    "Éviter l'amende de 35 M€ ou 7 % du chiffre d'affaires coûte 3 500 €.",
  ];
  for (const t of refuseMemeToleree) {
    it(`refuse même avec la tolérance : ${t.slice(0, 50)}`, () => {
      expect(findNonSsotPrices(t, TOLERE).length).toBeGreaterThan(0);
    });
  }

  it("un montant sans aucun contexte de sanction reste refusé", () => {
    expect(findNonSsotPrices("Le règlement impose 35 M€ de capital.", TOLERE)).toHaveLength(1);
  });

  it("par défaut (contrôle de conformité prudent), aucune sanction n'est tolérée", () => {
    expect(findNonSsotPrices("Amende de 35 M€ (AI Act).")).toHaveLength(1);
    expect(
      findNonSsotPrices("Amende de 35 M€ (AI Act).", { sanctionsLegalesTolerees: false }),
    ).toHaveLength(1);
  });
});
