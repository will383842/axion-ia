/** Avenants : un dossier d'essai MARQUÉ par l'équipe se propose à l'unité, jamais à « tous ». */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ dossiers: [] as Array<Record<string, unknown>> }));

vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/r2-storage", () => ({ getObjectBufferR2: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findMany: async () => h.dossiers },
    apporteurAvenant: { findMany: async () => [] },
  },
}));

import { NOTE_ESSAI, SIREN_SOCIETE } from "../../dossier-essai";
import { avenantEligible, lireEligiblesAvenant } from "../console";

const MAINTENANT = new Date("2026-12-27T12:00:00Z");
const dossier = (o: Record<string, unknown> = {}) => ({
  id: "a1",
  statut: "signe",
  signeParSocieteAt: new Date("2026-12-01"),
  resilieAt: null,
  siren: "123456782",
  signatureApporteur: { version: "2.6" },
  noteInterne: null,
  prenom: "P",
  nom: "N",
  email: "p@exemple.test",
  versionLien: 1,
  ...o,
});
const essai = { siren: SIREN_SOCIETE, noteInterne: NOTE_ESSAI };

beforeEach(() => {
  vi.unstubAllEnvs();
});

describe("avenant à l'unité", () => {
  const eligible = (o: Record<string, unknown>) => avenantEligible(dossier(o), null, MAINTENANT);

  it("essai marqué et signé : proposable", () => {
    expect(eligible(essai)).not.toBeNull();
  });
  it("SIREN de la Société sans la note de l'équipe : refusé", () => {
    expect(eligible({ siren: SIREN_SOCIETE })).toBeNull();
  });
  it("essai marqué sans signature : refusé", () => {
    expect(eligible({ ...essai, signatureApporteur: null })).toBeNull();
  });
  it("vrai apporteur : inchangé", () => {
    expect(eligible({})).not.toBeNull();
  });
});

describe.each([
  ["contrat 2.11 éteint", "false", undefined],
  ["contrat 2.11 allumé", "true", 1],
] as const)("proposer à tous, %s", (_n, allume, numero) => {
  it("aucun dossier d'essai, quel que soit son SIREN ; le vrai apporteur reste", async () => {
    vi.stubEnv("APPORTEURS_CONTRAT_2_11", allume);
    h.dossiers = [
      dossier({ id: "vrai" }),
      dossier({ id: "essai", ...essai }),
      dossier({ id: "essai-autre-siren", noteInterne: NOTE_ESSAI }),
      dossier({ id: "societe", siren: SIREN_SOCIETE }),
    ];
    const r = await lireEligiblesAvenant(numero, MAINTENANT);
    expect(r.map((x) => x.id)).toEqual(["vrai"]);
  });
});
