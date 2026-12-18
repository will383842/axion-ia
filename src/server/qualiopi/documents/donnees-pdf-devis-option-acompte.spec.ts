/** B1 — la photo porte l'acompte et le RIB seulement quand le devis les porte. Données fictives. */
import { describe, it, expect, vi } from "vitest";

vi.mock("./organisme", () => ({ getOrganismeIdentite: vi.fn() }));
vi.mock("@/server/qualiopi/config/site-settings", () => ({ getQualiopiConfig: vi.fn() }));
vi.mock("@/server/qualiopi/config/flag", () => ({ isQualiopiCertificationObtenue: vi.fn() }));

import { donneesPdfDevis, type ContextePdfDevis, type DevisPourPdf } from "./donnees-pdf-devis";

const contexte = {
  identite: { raisonSociale: "Organisme test" },
  regimeTva: "assujetti",
  tauxStandard: 20,
  certificationObtenue: false,
} as unknown as ContextePdfDevis;

const devis: DevisPourPdf = {
  numero: "AXI-DEV-2026-001",
  lignes: [{ designation: "Journée IA", quantite: 1, prixUnitaireHtCents: 149000 }],
  activite: null,
  refClient: null,
  financementSuggere: null,
  montantOpcoEstimeCents: null,
  resteAChargeCents: null,
  dateValidite: new Date("2027-01-15T10:00:00Z"),
  conditionsParticulieres: null,
  client: {
    type: "entreprise",
    raisonSociale: "Client test",
    siret: null,
    adresse: null,
    adresseRue: null,
    adresseCodePostal: null,
    adresseVille: null,
    contactEmail: null,
  },
};
const RIB = { iban: "FR7630006000011234567890189", bic: "AGRIFRPP", titulaire: "Titulaire test" };

describe("donneesPdfDevis : champs B1", () => {
  it("devis ordinaire : aucune clé nouvelle (photo identique à l'ancienne)", () => {
    const d = donneesPdfDevis(devis, contexte, new Date("2026-12-18T10:00:00Z"));
    expect(d).not.toHaveProperty("acompte");
    expect(d).not.toHaveProperty("rib");
    expect(d).not.toHaveProperty("optionPrix");
  });
  it("acompte + RIB du contexte figés dans la photo", () => {
    const d = donneesPdfDevis(
      { ...devis, acomptePct: 40, acompteDelaiJours: 8 },
      { ...contexte, rib: RIB },
      new Date("2026-12-18T10:00:00Z"),
    );
    expect(d.acompte).toEqual({ pct: 40, delaiJours: 8 });
    expect(d.rib).toEqual(RIB);
  });
  it("sans acompte, le RIB n'est pas figé", () => {
    const d = donneesPdfDevis(devis, { ...contexte, rib: RIB }, new Date("2026-12-18T10:00:00Z"));
    expect(d).not.toHaveProperty("rib");
  });
});
