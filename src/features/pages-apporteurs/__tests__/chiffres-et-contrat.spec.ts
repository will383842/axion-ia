/** Les chiffres des pages sont ceux de `pricing.ts`, du calcul et du texte du contrat. */
import { describe, expect, it } from "vitest";

import { COMMISSION_FORMATION_PAR_JOURNEE_EUR, JOURNEE_IA_TIER } from "@/content/pricing";
import { CONTRAT_V2_MARKDOWN } from "@/features/apporteurs-reseau/contrat-v2";
import { TAUX_BPS } from "@/features/apporteurs-reseau/regles";

import { EXEMPLE_CONTRAT_BASE_EUR, chiffresPages, lignesTableau } from "../chiffres";
import { conditions, formuleLongue } from "../formules";

const c = chiffresPages(true);
const normal = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");

describe("chiffres", () => {
  it("lus dans pricing.ts", () => {
    expect(c.commissionEur).toBe(COMMISSION_FORMATION_PAR_JOURNEE_EUR);
    expect(c.prixEur).toBe(JOURNEE_IA_TIER.priceFlat);
  });

  it("le taux est celui du calcul des commissions", () => {
    expect(c.tauxPourcent * 100).toBe(TAUX_BPS.implementation);
  });

  it("le contrat contient l'exemple 6 000 € HT … 900 €", () => {
    expect(EXEMPLE_CONTRAT_BASE_EUR).toBe(6000);
    expect(normal(CONTRAT_V2_MARKDOWN)).toContain(
      `${normal(c.exempleBase)} HT et payée en totalité donne ${normal(c.exempleResultat)}`,
    );
  });

  it("formule et conditions, mot pour mot (plan 12, B.1)", () => {
    expect(normal(formuleLongue(c))).toBe(
      "À titre indicatif, selon le contrat : 500 € HT par Journée IA payée par le client, et 15 % du montant HT des frais de mise en service payés par le client.",
    );
    expect(conditions(c).join(" ")).toBe(
      "La commission est due quand le client a payé toute sa facture. Si le client reçoit un avoir total, la commission est annulée ; un avoir partiel la réduit au prorata. Une remise au client réduit le forfait en proportion. Les montants sont hors taxes et avant vos cotisations. Il faut un SIREN actif pour signer.",
    );
  });

  it("tableau : 1, 2, 3, 6, 10 Journées", () => {
    expect(lignesTableau(c).map((l) => normal(l.total))).toEqual([
      "500 € HT",
      "1 000 € HT",
      "1 500 € HT",
      "3 000 € HT",
      "5 000 € HT",
    ]);
  });
});
