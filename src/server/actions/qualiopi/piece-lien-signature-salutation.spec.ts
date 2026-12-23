/**
 * Lot S6 — convention : le contact de la fiche n'est salué que si le lien part
 * à SON adresse de contact.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  piece: vi.fn(),
  client: vi.fn(),
  trainee: vi.fn(),
  enqueue: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    documentGenere: { findUnique: h.piece },
    client: { findUnique: h.client },
    trainee: { findUnique: h.trainee },
  },
}));
vi.mock("@/server/qualiopi/documents/signature/emettre-lien-signature", async (original) => ({
  ...(await original<object>()),
  emettreLienSignature: vi.fn().mockResolvedValue({
    data: { url: "https://axion-ia.com/s/jeton", expiresAt: new Date(), reemission: false },
  }),
}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: h.enqueue }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("./_guards", () => ({
  requireAdminWrite: vi.fn().mockResolvedValue({ userId: "adm", role: "super_admin" }),
  requireHabilitation: vi.fn().mockResolvedValue({ userId: "adm", role: "super_admin" }),
  logQualiopiActivity: vi.fn(),
}));

import { envoyerLienSignatureParEmailAction } from "./piece-lien-signature";

const DOC = "11111111-1111-4111-8111-111111111111";
const fiche = {
  raisonSociale: "Société Témoin",
  contactNom: "Zoé Sentinelle",
  contactEmail: "contact@example.invalid",
  contactFonction: null,
  contactCivilite: "Mme",
  contactPrenom: "Zoé",
  contactNomFamille: "SENTINELLE",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("DATABASE_URL", "postgresql://test:test@localhost:5432/test");
  h.piece.mockResolvedValue({
    id: DOC,
    type: "convention",
    numero: "AXI-CONV-2026-001",
    clientId: "c1",
    traineeId: "t1",
    sousTraitantId: null,
    sessionId: null,
    trainerId: null,
    session: null,
    client: fiche,
  });
  h.client.mockResolvedValue(fiche);
  h.trainee.mockResolvedValue({
    nom: "Autre",
    prenom: "Ana",
    email: "stagiaire@example.invalid",
    fonction: null,
  });
  h.enqueue.mockResolvedValue({ enqueued: true });
});

async function charge(partie: "client" | "beneficiaire"): Promise<Record<string, unknown>> {
  await envoyerLienSignatureParEmailAction({ documentGenereId: DOC, partie });
  expect(h.enqueue).toHaveBeenCalledTimes(1);
  return h.enqueue.mock.calls[0]![3] as Record<string, unknown>;
}

describe("convention — salutation", () => {
  it("lien envoyé au contact de la fiche : civilité et nom", async () => {
    expect((await charge("client"))["salutation"]).toEqual({
      civilite: "madame",
      nomFamille: "Sentinelle",
    });
  });

  it("lien envoyé à une autre adresse : « Bonjour, »", async () => {
    expect(await charge("beneficiaire")).not.toHaveProperty("salutation");
  });
});
