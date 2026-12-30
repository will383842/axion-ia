/**
 * Pièces émises autour de minuit, contre un VRAI Postgres (essais de la nuit :
 * `pnpm test:integration tests/integration/dates-pieces`).
 *
 * Vraies fonctions d'émission et de régénération ; seules la configuration,
 * l'identité de l'organisme et le rendu PDF sont simulés (on relève ses données).
 * Lignes de TEST, retirées en `afterAll`. Sans `DATABASE_URL`, ce fichier ÉCHOUE.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { PrismaClient } from "../../../prisma/generated/client";

const h = vi.hoisted(() => ({ pdf: [] as Array<Record<string, unknown>> }));

vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: async () => ({
    raisonSociale: "Organisme d'essai",
    nda: "00000000000",
    qualiopi: "",
    siret: "0".repeat(14),
    adresseSiege: "1 rue de l'Essai, 00000 Essai",
    adresseExercice: "1 rue de l'Essai, 00000 Essai",
    email: "essai@example.invalid",
    telephone: "+33000000000",
    site: "https://example.invalid",
  }),
}));
vi.mock("@/server/qualiopi/documents/conformite", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  assertOrganismeComplet: () => undefined,
}));
vi.mock("@/server/qualiopi/config/site-settings", () => ({
  getQualiopiConfig: async (cle: string) =>
    cle === "regime_tva"
      ? "assujetti"
      : cle === "taux_tva_standard_percent"
        ? 20
        : cle === "delai_paiement_jours"
          ? 30
          : "",
}));
vi.mock("@/server/qualiopi/documents/documents-service", () => ({
  generateDocument: async (i: {
    element?: { props: { data: Record<string, unknown> } };
    buildElement?: (numero: string) => { props: { data: Record<string, unknown> } };
  }) => {
    h.pdf.push((i.element ?? i.buildElement!("interne")).props.data);
    return { id: null, numero: "interne", pdfUrl: null, hashSha256: "x" };
  },
}));

import { genererFactureLibre } from "@/server/qualiopi/financements/facture-libre";
import { genererPdfFactureFormation } from "@/server/qualiopi/financements/facture-formation-emission";

const db = new PrismaClient();
let clientId = "";
const crees: string[] = [];

async function emettre(n: number) {
  const faites = await Promise.all(
    Array.from({ length: n }, () =>
      genererFactureLibre({
        clientId,
        activite: "formation",
        lignes: [{ designation: "Essai", quantite: 1, prixUnitaireHtCents: 10_000 }],
      }),
    ),
  );
  crees.push(...faites.map((f) => f.factureId));
  return db.factureFormation.findMany({
    where: { id: { in: faites.map((f) => f.factureId) } },
    orderBy: { numero: "asc" },
  });
}

const sequence = (numero: string): number => Number(numero.split("-").at(-1));
const a = (iso: string): void => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(iso));
};

beforeAll(async () => {
  const client = await db.client.create({
    data: {
      numero: `TEST-DATES-${Date.now()}`,
      raisonSociale: "Client d'essai",
      adresse: "2 rue de l'Essai, 00000 Essai",
    },
  });
  clientId = client.id;
});
afterEach(() => {
  vi.useRealTimers();
});
afterAll(async () => {
  await db.factureFormation.deleteMany({ where: { id: { in: crees } } });
  await db.client.delete({ where: { id: clientId } });
  await db.$disconnect();
});

describe("émissions autour de minuit, le 1er janvier", () => {
  it("avant la bascule : date, année et échéance en UTC, PDF régénéré à l'identique", async () => {
    // 0 h 30 à Paris le 1er juillet 2026 : la pièce a été imprimée au 30/06.
    a("2026-06-30T22:30:00Z");
    const [f] = await emettre(1);
    const emis = h.pdf.at(-1)!;
    expect(f!.numero).toMatch(/^AXI-FACT-2026-/);
    expect(emis["dateEmission"]).toBe("30/06/2026");
    expect(emis["dateEcheance"]).toBe("30/07/2026");

    a("2027-03-01T12:00:00Z");
    await genererPdfFactureFormation(f!.id);
    const regenere = h.pdf.at(-1)!;
    expect(regenere["numero"]).toBe(f!.numero);
    expect(regenere["dateEmission"]).toBe("30/06/2026");
    expect(regenere["dateEcheance"]).toBe("30/07/2026");
  });

  it("de part et d'autre de minuit, et en même temps : deux séries sans trou ni doublon", async () => {
    a("2026-12-31T22:59:59Z");
    const veille = await emettre(2);
    a("2026-12-31T23:00:00Z");
    const [premiere, deuxieme] = await emettre(2);

    expect(veille.map((f) => f.numero.slice(0, 13))).toEqual(["AXI-FACT-2026", "AXI-FACT-2026"]);
    expect(sequence(veille[1]!.numero)).toBe(sequence(veille[0]!.numero) + 1);
    expect(premiere!.numero).toBe("AXI-FACT-2027-001");
    expect(deuxieme!.numero).toBe("AXI-FACT-2027-002");
    for (const pdf of h.pdf.slice(-2)) {
      expect(pdf["dateEmission"]).toBe("01/01/2027");
      expect(pdf["dateEcheance"]).toBe("31/01/2027");
    }
    expect(premiere!.montantTtcCents).toBe(12_000);
  });

  it.each([
    ["2027-06-30T22:30:00Z", "01/07/2027", "31/07/2027"],
    ["2027-10-09T22:30:00Z", "10/10/2027", "09/11/2027"],
  ])("heure d'été et changement d'heure : %s", async (instant, emission, echeance) => {
    a(instant);
    await emettre(1);
    expect(h.pdf.at(-1)!["dateEmission"]).toBe(emission);
    expect(h.pdf.at(-1)!["dateEcheance"]).toBe(echeance);
  });
});
