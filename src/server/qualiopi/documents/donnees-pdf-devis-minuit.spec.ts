/** Date d'émission imprimée sur le devis autour de minuit ; la validité ne change pas. */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/qualiopi/config/site-settings", () => ({ getQualiopiConfig: async () => "" }));
vi.mock("./organisme", () => ({ getOrganismeIdentite: async () => ({}) }));
vi.mock("@/server/qualiopi/devis/interrupteur-formules", () => ({
  formulesActives: async () => false,
}));

import { donneesPdfDevis, type ContextePdfDevis, type DevisPourPdf } from "./donnees-pdf-devis";

const devis: DevisPourPdf = {
  numero: "AXI-DEV-2027-001",
  lignes: [],
  activite: null,
  refClient: null,
  financementSuggere: null,
  montantOpcoEstimeCents: null,
  resteAChargeCents: null,
  // Fin de journée à Paris : son jour UTC est le jour imprimé.
  dateValidite: new Date("2027-01-31T22:59:59Z"),
  conditionsParticulieres: null,
  client: {
    type: "entreprise",
    raisonSociale: "Client d'essai",
    siret: null,
    adresse: null,
    adresseRue: null,
    adresseCodePostal: null,
    adresseVille: null,
    contactEmail: null,
  },
};
const contexte = {
  identite: { qualiopi: "" },
  regimeTva: "assujetti",
  tauxStandard: 20,
  certificationObtenue: false,
} as unknown as ContextePdfDevis;

const pdf = (instant: string) => donneesPdfDevis(devis, contexte, new Date(instant));

describe("date d'émission du devis", () => {
  it.each([
    // Avant la bascule : jour UTC, comme les devis déjà remis.
    ["2026-06-30T22:30:00Z", "30/06/2026"],
    ["2026-12-31T22:59:59Z", "31/12/2026"],
    ["2026-12-31T23:30:00Z", "01/01/2027"],
    ["2027-06-30T22:30:00Z", "01/07/2027"],
    ["2027-10-09T22:30:00Z", "10/10/2027"],
  ])("%s → %s", (instant, attendu) => {
    expect(pdf(instant).dateEmission).toBe(attendu);
    expect(pdf(instant).dateValidite).toBe("31/01/2027");
  });
});
