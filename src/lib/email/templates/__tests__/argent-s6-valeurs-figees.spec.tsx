/**
 * Lot S6 — ARGENT : avant de toucher aux salutations, on fige ce qui engage de
 * l'argent dans les e-mails « pièces et argent » : objet, montants, numéros,
 * échéances et liens. Les pièces jointes sont figées côté émetteurs
 * (`confirmation-commande.spec.ts`, `facturation-emails-facture.spec.ts`). Les deux
 * gabarits en sommeil sont figés dans les essais qui ont le droit de les citer.
 */

import { describe, expect, it } from "vitest";

import { renderEmailTemplate } from "../index";
import { horsOutlook } from "./hors-outlook";

const CHARGE: Record<string, unknown> = {
  contactName: "Zoé Sentinelle",
  clientNom: "Zoé Sentinelle",
  signataireNom: "Zoé Sentinelle",
  destinataireNom: "Zoé Sentinelle",
  contactNom: "Zoé Sentinelle",
  raisonSociale: "Société Témoin",
  numero: "AXI-FACT-2026-042",
  invoiceNumber: "AXI-INV-2026-007",
  numeroFacture: "AXI-FACT-2026-099",
  amountTtc: "1 234,56 € TTC",
  montantLabel: "2 345,67 € TTC",
  montantDu: "3 456,78 € TTC",
  montantHtLabel: "4 000,00 €",
  montantTvaLabel: "800,00 €",
  montantTtcLabel: "4 800,00 €",
  dateEcheanceLabel: "11/08/2026",
  dateEcheance: "12/09/2026",
  joursRetard: 17,
  penalitesLabel: "Pénalités : 45,12 € au total.",
  paidAt: "13/10/2026",
  payeeLe: "14/10/2026",
  expiresAt: "15/11/2026",
  refundPercentage: 50,
  paymentType: "deposit",
  bookingId: "bk-777",
  checkoutUrl: "https://paiement.example.invalid/c/abc",
  retryUrl: "https://paiement.example.invalid/r/abc",
  signatureUrl: "https://axion-ia.com/fr/portail/signer/jeton-temoin",
  lienFacture: "https://axion-ia.com/fr/facture/temoin",
  lienDossier: "https://axion-ia.com/api/qualiopi/suivi-opco/j/dossier",
  liens: { oui: "https://axion-ia.com/oui", pasEncore: "https://axion-ia.com/pas" },
  dateLimiteDepot: "16/12/2026",
  dateDebutSession: "17/01/2027",
  numeroSession: "S-2027-01",
  intituleFormation: "Formation témoin",
  titreFormation: "Formation témoin",
  nomOpco: "Atlas",
  interventionType: "Journée IA",
  notes: "Précision témoin",
};

const GABARITS = [
  "payment-link",
  "payment-receipt",
  "payment-failed",
  "force-majeure-notice",
  "cancellation-confirmed-by-user",
  "qualiopi-relance-impayee",
  "devis-commande-confirmation",
  "convention-envoi",
  "facture-envoi",
] as const;

const VALEURS =
  /\d[\d \u00a0\u202f]*(?:,\d{2})?[ \u00a0\u202f]?(?:€(?: TTC| HT)?|%)|AXI-[A-Z]+-\d{4}-\d{3}|S-\d{4}-\d{2}|\b\d{2}\/\d{2}\/\d{4}\b|\b\d+ jours\b|bk-777/g;

async function figer(
  gabarit: (typeof GABARITS)[number],
  extra: Record<string, unknown> = {},
  locale: "fr" | "en" = "fr",
) {
  const r = await renderEmailTemplate(gabarit, locale, { ...CHARGE, ...extra });
  const texte = r.text.replace(/\s+/g, " ");
  return {
    objet: r.subject,
    valeurs: texte.match(VALEURS),
    liens: [...horsOutlook(r.html).matchAll(/href="([^"]+)"/g)]
      .map((m) => m[1]!)
      .filter((h) => /example\.invalid|signer|facture\/|booking|suivi-opco|\/oui|\/pas/.test(h)),
  };
}

describe("S6 — montants, numéros, échéances et liens figés", () => {
  it.each(GABARITS)("%s", async (gabarit) => {
    expect(await figer(gabarit)).toMatchSnapshot();
  });

  it.each(["ferme", "mise_en_demeure", "avant_contentieux"])("relance — ton %s", async (ton) => {
    expect(await figer("qualiopi-relance-impayee", { ton, soldePartiel: true })).toMatchSnapshot();
  });

  // Le corps de la relance n'existe qu'en français : on fige quand même ce que
  // rend la langue `en` (objet et valeurs).
  it.each(GABARITS)("%s — en anglais", async (gabarit) => {
    expect(await figer(gabarit, {}, "en")).toMatchSnapshot();
  });

  it.each(["fr", "en"] as const)("avoir (`estAvoir`), %s", async (locale) => {
    expect(await figer("facture-envoi", { estAvoir: true }, locale)).toMatchSnapshot();
  });

  it.each([
    ["avec ancienneté", {}],
    ["sans ancienneté", { joursRetard: undefined }],
  ])("relance — pré-en-tête %s", async (_cas, extra) => {
    const r = await renderEmailTemplate("qualiopi-relance-impayee", "fr", { ...CHARGE, ...extra });
    // Le pré-en-tête est le bloc masqué en tête du HTML ; son bourrage invisible est retiré.
    const preEnTete = />([^<>]*reste dû[^<>]*)</.exec(r.html)?.[1];
    expect(preEnTete).toBeDefined();
    expect(preEnTete).toMatchSnapshot();
  });
});
