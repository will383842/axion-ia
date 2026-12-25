import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { bd, vider } from "./aide/base-annulations";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("./aide/base-annulations")).fake }));
vi.mock("@/server/queue/queues", async () => ({
  enqueueEmail: (await import("./aide/base-annulations")).enqueueEmailFictif,
}));
vi.mock("@/lib/destinataires-internes", () => ({ destinataireAlertesInternes: () => "w@x.test" }));
vi.mock("../commissions", () => ({
  dejaEnvoye: async (jobId: string) =>
    (await import("./aide/base-annulations")).bd.jobIds.has(jobId),
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { constaterAnnulations } from "../annulations-rendez-vous";

// Contrat 2.11, art. 3.2 : l'attribution est définitive dès la RÉSERVATION, même si le rendez-vous est
// ensuite annulé. `constaterAnnulations` juge sur le CONTRAT (comme `validation-rendez-vous.ts`), pas sur
// la ligne de réservation, qui dit « rendez_vous » quand elle a été écrite interrupteur éteint.
const MAINT = new Date("2026-11-05T10:00:00Z");

function dossier(version: string | null, regle = "rendez_vous") {
  bd.pres.push({
    id: "P1",
    apporteurId: "A1",
    apporteur: { signatureApporteur: version ? { version } : null },
  });
  bd.res.push({
    presentationId: "P1",
    regle,
    echueAt: null,
    valideeAt: null,
    rendezVousCle: null,
    rendezVousPrisAt: null,
    rendezVousAt: null,
  });
  bd.props.push({
    presentationId: "P1",
    rendezVousCle: "calendly:E1",
    prisAt: new Date("2026-10-10T09:00:00Z"),
    rendezVousAt: new Date("2026-11-03T09:00:00Z"),
    ecarteeAt: null,
    retenueAt: null,
  });
  bd.calendly.push({
    id: "E1",
    status: "canceled",
    cancelerType: "host",
    startTime: new Date("2026-11-03T09:00:00Z"),
  });
}

beforeEach(() => {
  vider();
  delete process.env.APPORTEURS_RESERVATION_SUFFIT;
});
afterEach(() => vi.unstubAllEnvs());

describe("annulations : la ligne ne juge plus, le contrat juge", () => {
  it("contrat 2.11, ligne « rendez_vous », 5b allumé : annulé après la réservation, rien n'est retenu", async () => {
    vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "true");
    dossier("2.11");
    expect(await constaterAnnulations(MAINT)).toBe(0);
    expect(bd.annulations).toHaveLength(0);
    expect(bd.alertes).toHaveLength(0);
  });

  it("contrat 2.8, ligne « rendez_vous », 5b allumé : comme avant, l'annulation est constatée", async () => {
    vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "true");
    dossier("2.8");
    expect(await constaterAnnulations(MAINT)).toBe(1);
    expect(bd.annulations).toHaveLength(1);
  });

  it("contrat 2.11, ligne « rendez_vous », 5b ÉTEINT : comportement actuel, l'annulation est constatée", async () => {
    dossier("2.11");
    expect(await constaterAnnulations(MAINT)).toBe(1);
  });

  it("ligne « reservation » : jamais constatée (inchangé)", async () => {
    vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "true");
    dossier("2.11", "reservation");
    expect(await constaterAnnulations(MAINT)).toBe(0);
  });

  it("contrat 2.6 (sans signature ≥ 2.8) : l'annulation est constatée comme avant", async () => {
    vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "true");
    dossier("2.6");
    expect(await constaterAnnulations(MAINT)).toBe(1);
  });
});
