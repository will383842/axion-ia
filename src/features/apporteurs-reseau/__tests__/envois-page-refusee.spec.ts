/**
 * @vitest-environment node
 */
// ZT-R : l'émetteur de l'e-mail « Votre page n'a pas été retenue » : clé d'idempotence stable et repli.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ enqueue: vi.fn() }));

vi.mock("@/server/queue/queues", () => ({ enqueueEmail: h.enqueue }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique: vi.fn().mockResolvedValue(null) },
    presentationEntreprise: { findUnique: vi.fn().mockResolvedValue(null) },
  },
}));
vi.mock("../retrait", async (orig) => ({
  ...(await orig<typeof import("../retrait")>()),
  retraitDe: vi.fn().mockResolvedValue(null),
  argentEnJeu: vi.fn().mockResolvedValue(false),
}));
vi.mock("../modeles-emails", () => ({
  appliquerModele: vi.fn(async (e: { payload: Record<string, unknown> }) => e.payload),
}));
vi.mock("@/server/email/envoi-monde", async (orig) => ({
  ...(await orig<typeof import("@/server/email/envoi-monde")>()),
  retirerEnvoiEchoue: vi.fn().mockResolvedValue(undefined),
}));

import { envoyerEmailPageRefusee } from "../envois";

const base = {
  apporteurId: "app-1",
  memberId: "11111111-1111-4111-8111-111111111111",
  destinataire: "camille@exemple.invalid",
  prenom: "Camille",
  note: "Photo floue, merci de la refaire.",
  refuseLe: new Date("2026-12-07T10:00:00Z"),
};
const cle = (c: unknown[]) => (c[4] as { jobId: string }).jobId;

beforeEach(() => {
  h.enqueue.mockReset();
  h.enqueue.mockResolvedValue({ enqueued: true });
});

describe("envoyerEmailPageRefusee", () => {
  it("jobId = fiche + horodatage du refus, identique entre deux appels", async () => {
    await envoyerEmailPageRefusee({ ...base });
    await envoyerEmailPageRefusee({ ...base });
    const attendu = `apporteur-page-refusee-${base.memberId}-${base.refuseLe.getTime()}`;
    expect(h.enqueue.mock.calls.map(cle)).toEqual([attendu, attendu]);
  });

  it("un autre refus (autre horodatage) a une autre clé", async () => {
    await envoyerEmailPageRefusee({ ...base });
    await envoyerEmailPageRefusee({ ...base, refuseLe: new Date("2026-12-08T10:00:00Z") });
    const [a, b] = h.enqueue.mock.calls.map(cle);
    expect(a).not.toBe(b);
  });

  it("gabaritRepli apporteur-page-precisions et note dans la charge", async () => {
    await envoyerEmailPageRefusee({ ...base });
    const [nom, , , payload] = h.enqueue.mock.calls[0]!;
    expect(nom).toBe("apporteur-page-refusee");
    expect(payload).toMatchObject({
      note: base.note,
      texteLibre: base.note,
      gabaritRepli: "apporteur-page-precisions",
    });
  });
});
