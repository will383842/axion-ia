/**
 * REFONTE-488 — devis protégé : la convention ne réclame aucun acompte (0 % passé au gabarit), quel
 * que soit le pourcentage demandé. Devis sans décision : le pourcentage demandé passe, comme avant.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type React from "react";

vi.mock("@/lib/prisma", () => ({
  prisma: { trainingSession: { findUnique: vi.fn() }, devis: { findUnique: vi.fn() } },
}));
vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("@/server/qualiopi/documents/organisme", () => ({ getOrganismeIdentite: vi.fn() }));
vi.mock("@/server/qualiopi/documents/documents-service", () => ({ generateDocument: vi.fn() }));
vi.mock("@/server/qualiopi/config/flag", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  isQualiopiCertificationObtenue: vi.fn(),
}));

import { prisma } from "@/lib/prisma";
import { getOrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { generateDocument } from "@/server/qualiopi/documents/documents-service";
import { isQualiopiCertificationObtenue } from "@/server/qualiopi/config/flag";
import { produireConvention } from "./producteurs";

const findUnique = (
  prisma as unknown as { trainingSession: { findUnique: ReturnType<typeof vi.fn> } }
).trainingSession.findUnique;
const reglage = isQualiopiCertificationObtenue as ReturnType<typeof vi.fn>;

const IDENTITE = {
  raisonSociale: "Axion-IA SAS",
  nda: "84691234567",
  qualiopi: "FR-2024-001",
  siret: "12345678901234",
  adresseSiege: "1 rue de la Paix, 69001 Lyon",
  adresseExercice: "1 rue de la Paix, 69001 Lyon",
  email: "contact@axion-ia.fr",
  telephone: "+33 1 00 00 00 00",
  site: "https://www.axion-ia.fr",
};

const SESSION = {
  id: "s-1",
  clientId: "c-1",
  titreSession: "IA pour bien commencer",
  dateDebut: new Date("2026-12-01T08:00:00Z"),
  dateFin: new Date("2026-12-01T16:00:00Z"),
  modalite: "presentiel",
  lieuType: "sur_site",
  lieuIntitule: "SCI Invest Sun",
  lieuAdresse: "2 avenue Alsace-Lorraine",
  lieuCodePostal: "38000",
  lieuVille: "Lyon",
  lieuSalle: null,
  lieuVisioUrl: null,
  nbParticipantsPrevus: 2,
  enrollments: [],
  montantHtCents: 140_000,
  formationSnapshot: null,
  formation: {
    objectifsPedagogiques: ["Utiliser l'IA"],
    dureeHeures: 7,
    offreSite: { publicViseFr: "Dirigeants" },
  },
  client: {
    raisonSociale: "SCI Invest Sun",
    siret: "98765432100011",
    adresse: "10 avenue du Client",
    contactNom: "Gérante",
    contactEmail: null,
    opco: "OPCO Atlas",
    opcoIdentifie: true,
  },
};

type Element = React.ReactElement<{
  data: Record<string, unknown>;
  identite: { qualiopi: string };
}>;
let dernier: Element | null = null;

beforeEach(() => {
  vi.clearAllMocks();
  dernier = null;
  findUnique.mockResolvedValue(SESSION);
  (getOrganismeIdentite as ReturnType<typeof vi.fn>).mockResolvedValue(IDENTITE);
  (generateDocument as ReturnType<typeof vi.fn>).mockImplementation(
    async (input: { buildElement: (n: string) => React.ReactElement }) => {
      dernier = input.buildElement("AXI-DOC-TEST") as Element;
      return { id: "doc-1", numero: "AXI-DOC-TEST" };
    },
  );
});

import { figerDecision } from "@/server/qualiopi/devis/retractation/decision-figee";

const devis = (prisma as unknown as { devis: { findUnique: ReturnType<typeof vi.fn> } }).devis
  .findUnique;

const piece = (metadata: unknown) => ({
  id: "d-1",
  numero: "DEV-1",
  client: { type: "entreprise" },
  documentGenere: { metadata, annuleeAt: null, signatures: [] },
});

describe("produireConvention — acompte et délai du devis", () => {
  const protegee = figerDecision({
    lieu: "sur_place",
    effectif: 3,
    source: "saisie",
    remisEnRendezVous: false,
  });

  it.each([
    ["devis protégé", { retractation: protegee }, 0],
    ["décision illisible", { retractation: {} }, 0],
    ["devis sans décision", {}, 30],
  ])("%s", async (_nom, metadata, attendu) => {
    reglage.mockReturnValue(true);
    findUnique.mockResolvedValue({ ...SESSION, devisId: "d-1", devis: { journeeIa: false } });
    devis.mockResolvedValue(piece(metadata));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await produireConvention("s-1", { acomptePercent: 30 });
    expect(r).toMatchObject({ ok: true, details: { acomptePercent: attendu } });
    expect(dernier?.props.data.acomptePercent).toBe(attendu);
  });
});
