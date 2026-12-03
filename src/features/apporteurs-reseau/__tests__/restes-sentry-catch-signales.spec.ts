// Quatre catch qui avalaient une erreur sans la signaler : ils appellent désormais
// `signalerErreurReseau` (NOM de l'erreur seulement), sans changer le comportement métier.

import { beforeEach, describe, expect, it, vi } from "vitest";

const capture = vi.hoisted(() => vi.fn());
const envoyerMock = vi.hoisted(() => vi.fn());
const findUnique = vi.hoisted(() => vi.fn());
const findMany = vi.hoisted(() => vi.fn());

vi.mock("@/server/queue/lib/sentry-worker", () => ({
  captureWorkerError: (...a: unknown[]) => capture(...a),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique },
    presentationEntreprise: { findUnique },
    factureFormation: { findMany },
  },
}));
vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/lib/destinataires-internes", () => ({
  destinataireAlertesInternes: () => "x@x.invalid",
}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn().mockResolvedValue({}) }));
vi.mock("../envois", () => ({ envoyer: (...a: unknown[]) => envoyerMock(...a) }));
vi.mock("../etablissement-presentation", () => ({ lireEtablissements: async () => new Map() }));
vi.mock("../alerte-interne", () => ({ alerteInterne: async () => true }));
vi.mock("@/server/notifications/channels/telegram", () => {
  throw new Error("secret-jean@example.com");
});

const SECRET = "secret-jean@example.com";

function toutesLesCharges(): string {
  return JSON.stringify(
    capture.mock.calls.map((c) => [c[0], c[1], (c[3] as Error).message, (c[3] as Error).stack]),
  );
}

beforeEach(() => {
  capture.mockReset();
  envoyerMock.mockReset();
  findUnique.mockReset();
  findMany.mockReset();
});

describe("catch signalés sans donnée personnelle", () => {
  it("surveillance : l'alerte Telegram en échec est signalée, l'alerte part toujours", async () => {
    const { alerteSurveillance } = await import("../surveillance-passages");
    const ok = await alerteSurveillance({
      code: "c",
      cle: "k",
      titre: "t",
      message: "m",
      cibleId: "id",
      maintenant: new Date("2026-12-03T10:00:00Z"),
    });
    expect(ok).toBe(true);
    expect(capture).toHaveBeenCalledTimes(1);
    expect(toutesLesCharges()).toContain("surveillance : alerte Telegram");
    expect(toutesLesCharges()).not.toContain(SECRET);
  });

  it("paiement intégral : lecture échouée → carte vide (inchangé) + signalement", async () => {
    findMany.mockRejectedValue(Object.assign(new Error(SECRET), { name: "PrismaError" }));
    const { paiementsIntegrauxParFacture } = await import("../paiement-integral");
    const r = await paiementsIntegrauxParFacture(["f1"]);
    expect(r).toBeInstanceOf(Map);
    expect(r.size).toBe(0);
    expect(capture).toHaveBeenCalledTimes(1);
    expect(toutesLesCharges()).toContain("PrismaError");
    expect(toutesLesCharges()).not.toContain(SECRET);
  });

  it("manquement : e-mail non envoyé → ne lève pas, signalé", async () => {
    findUnique.mockResolvedValue({ prenom: "Jean", email: SECRET });
    envoyerMock.mockRejectedValue(new Error(SECRET));
    const { prevenir } = await import("../manquement");
    await expect(prevenir("a1", "p1", {}, "job1", [])).resolves.toBeUndefined();
    expect(capture).toHaveBeenCalledTimes(1);
    expect(toutesLesCharges()).toContain("manquement : e-mail non envoyé");
    expect(toutesLesCharges()).not.toContain(SECRET);
  });

  it("attribution : chaque essai en échec est signalé, le résultat reste « non parti »", async () => {
    findUnique.mockResolvedValue({
      id: "p1",
      denomination: "Entreprise",
      apporteurId: "a1",
      apporteur: { prenom: "Jean", nom: "Dupont", email: SECRET },
    });
    envoyerMock.mockRejectedValue(new Error(SECRET));
    const { notifierDecisionAttribution } = await import("../notification-attribution");
    await expect(
      notifierDecisionAttribution({
        factureId: "f1",
        choisie: null,
        ecartes: ["p1"],
        motif: "m",
        siretCommande: null,
      }),
    ).resolves.toBeUndefined();
    expect(envoyerMock).toHaveBeenCalledTimes(2);
    expect(
      capture.mock.calls.filter((c) => (c[3] as Error).message.includes("envoi échoué")),
    ).toHaveLength(2);
    expect(toutesLesCharges()).not.toContain(SECRET);
  });
});
