// Corbeille indisponible : l'adresse du destinataire est masquée dans le journal et dans l'alerte.

import { describe, it, expect, vi, beforeEach } from "vitest";

const doublures = vi.hoisted(() => ({
  add: vi.fn(),
  verdict: vi.fn(),
  resoudreMode: vi.fn(),
  garer: vi.fn(),
  journaliser: vi.fn(),
  alerte: vi.fn(),
}));

vi.mock("bullmq", () => ({
  Queue: class {
    readonly name: string;
    constructor(name: string) {
      this.name = name;
    }
    add = doublures.add;
    removeRepeatable = vi.fn();
    getRepeatableJobs = vi.fn().mockResolvedValue([]);
  },
}));
vi.mock("../connection", () => ({
  getBullConnection: () => ({ host: "doublure" }),
  getBullConnectionOrThrow: () => ({ host: "doublure" }),
  isBullmqDisabled: () => false,
}));
vi.mock("@/server/email/outbox-service", () => ({
  resoudreMode: (...a: unknown[]) => doublures.resoudreMode(...a),
  garerPourValidation: (...a: unknown[]) => doublures.garer(...a),
}));
vi.mock("@/server/email/email-log", () => ({
  journaliserEnAttente: (...a: unknown[]) => doublures.journaliser(...a),
}));
vi.mock("@/lib/email/templates", () => ({
  sujetDuGabarit: () => "Votre facture",
}));
vi.mock("@/server/qualiopi/alertes/alertes-service", () => ({
  creerOuDedup: (...a: unknown[]) => doublures.alerte(...a),
}));
vi.mock("@/server/email/suppression", () => ({
  verdictAvantEnvoi: (...a: unknown[]) => doublures.verdict(...a),
  signalerRetenue: vi.fn(),
}));

import { enqueueEmail } from "../queues";

beforeEach(() => {
  doublures.add.mockReset().mockResolvedValue({ id: "job-1" });
  doublures.verdict.mockReset().mockResolvedValue({ retenu: false });
  // Le cas qui compte : une règle d'automatisation a passé le gabarit en `auto`.
  doublures.resoudreMode.mockReset().mockResolvedValue("auto");
  doublures.garer.mockReset().mockResolvedValue("outbox-1");
  doublures.journaliser.mockReset().mockResolvedValue(undefined);
  doublures.alerte.mockReset().mockResolvedValue(undefined);
});

describe("corbeille indisponible", () => {
  it("n'écrit l'adresse en clair ni au journal ni dans l'alerte", async () => {
    const journal = vi.spyOn(console, "error").mockImplementation(() => {});
    doublures.garer.mockResolvedValue(null);
    await enqueueEmail(
      "facture-envoi",
      "personne.essai@exemple.invalid",
      "fr",
      {},
      { exigerValidation: true },
    );
    expect(doublures.alerte).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(doublures.alerte.mock.calls)).not.toContain("personne.essai");
    expect(JSON.stringify(journal.mock.calls)).not.toContain("personne.essai");
    journal.mockRestore();
  });
});
