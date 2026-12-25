import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v, encryptPii: (v: string) => v }));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "h" }));
vi.mock("@/features/apporteurs-reseau/etablissement-presentation", () => ({
  enregistrerEtablissement: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/avenant/depot", () => ({
  lireAvenantEnregistre: async () => null,
}));

import { reserverPresentation } from "../appel-reservation";

const DECLARE = new Date("2026-12-16T10:00:00.000Z");

function tx(version: string | null) {
  const ecritures: Array<Record<string, unknown>> = [];
  return {
    ecritures,
    t: {
      submission: { findUnique: async () => null },
      presentationEntreprise: { create: async () => ({ id: "p1" }) },
      apporteurReseau: {
        findUnique: async () => ({ signatureApporteur: version ? { version } : null }),
      },
      presentationReservation: {
        create: async (a: { data: Record<string, unknown> }) => ecritures.push(a.data),
      },
    } as never,
  };
}

afterEach(() => vi.unstubAllEnvs());

describe("appel-reservation : la règle écrite est celle que rend regleDe", () => {
  it("contrat 2.11, 5b allumé : « reservation »", async () => {
    vi.stubEnv("APPORTEURS_VALIDATION_RDV", "true");
    vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "true");
    const { ecritures, t } = tx("2.11");
    await reserverPresentation(
      t,
      { submissionId: "s", siret: "73282932000074" },
      "732829320",
      "a",
      DECLARE,
    );
    expect(ecritures).toHaveLength(1);
    expect(ecritures[0]).toMatchObject({ regle: "reservation" });
  });

  it("contrat 2.11, 5b éteint : « rendez_vous » (comportement actuel)", async () => {
    vi.stubEnv("APPORTEURS_VALIDATION_RDV", "true");
    const { ecritures, t } = tx("2.11");
    await reserverPresentation(
      t,
      { submissionId: "s", siret: "73282932000074" },
      "732829320",
      "a",
      DECLARE,
    );
    expect(ecritures[0]).toMatchObject({ regle: "rendez_vous" });
  });

  it("contrat 2.8, 5b allumé : « rendez_vous » (inchangé)", async () => {
    vi.stubEnv("APPORTEURS_VALIDATION_RDV", "true");
    vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "true");
    const { ecritures, t } = tx("2.8");
    await reserverPresentation(
      t,
      { submissionId: "s", siret: "73282932000074" },
      "732829320",
      "a",
      DECLARE,
    );
    expect(ecritures[0]).toMatchObject({ regle: "rendez_vous" });
  });

  it("contrat 2.6 : aucune ligne écrite", async () => {
    vi.stubEnv("APPORTEURS_VALIDATION_RDV", "true");
    vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "true");
    const { ecritures, t } = tx("2.6");
    await reserverPresentation(
      t,
      { submissionId: "s", siret: "73282932000074" },
      "732829320",
      "a",
      DECLARE,
    );
    expect(ecritures).toHaveLength(0);
  });
});
